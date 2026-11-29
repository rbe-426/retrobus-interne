using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Net.NetworkInformation;
using System.Reflection;
using System.Threading;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Threading;
using IneoRbe.Desktop.Services;
using IneoRbe.Desktop.Views;

namespace IneoRbe.Desktop
{
    // Compatible .NET Framework 4.0 (Windows XP SP3 -> 11) : pas de async/await ni de HttpClient.
    // Le réseau s'exécute sur un thread d'arrière-plan ; l'interface n'est modifiée que via Ui().
    public partial class MainWindow : Window
    {
        private readonly UpdateClient _updateClient = new UpdateClient();
        private readonly UcIdentityClient _identityClient = new UcIdentityClient();
        private readonly SaeivConfig _config = SaeivStore.Load();
        private readonly AnnouncementEngine _engine;
        // Plus affiché : sert uniquement à ouvrir les écrans et la mire de test commandés à distance par le véhicule pilote.
        private readonly SimulatorView SimulatorPage = new SimulatorView();
        private readonly DispatcherTimer _syncTimer = new DispatcherTimer { Interval = TimeSpan.FromSeconds(60) };
        private readonly DispatcherTimer _positionTimer = new DispatcherTimer { Interval = TimeSpan.FromSeconds(15) };
        private volatile bool _positionBusy;
        private readonly List<PilotCommandResult> _pendingResults = new List<PilotCommandResult>();
        private readonly object _resultsLock = new object();
        private readonly object _updateLock = new object();
        private readonly string _releaseVersion;
        private UpdateDescriptor _availableUpdate;
        private string _serial;
        private volatile string _screensRevision;
        private volatile string _contentRevision = ContentSync.LoadApplied();
        private volatile string _contentNote;
        private readonly object _syncLock = new object();
        private MaintenanceLink _maintenanceLink;
        private ConsoleLink _consoleLink;
        private volatile string _vehicleName = string.Empty;
        private volatile string _updateLevel = MaintenanceProtocol.Unknown;
        private volatile string _updateDetail = "Vérification pas encore effectuée.";
        private volatile string _updateVersion;
        private volatile string _profileName;
        private bool _serialRead;
        private bool _cacheShown;
        private bool _profileShown;
        private bool _syncBusy;
        private volatile bool _syncAgain;

        public MainWindow()
        {
            InitializeComponent();
            var version = Assembly.GetExecutingAssembly().GetName().Version;
            _releaseVersion = ReleaseVersion.Format(version);
            var versionText = "Version installée : " + _releaseVersion;
            VersionText.Text = versionText;
            StatusVersionText.Text = versionText;
            TlsModeText.Text = HttpTransport.UsesEmbeddedTls
                ? "Chiffrement : TLS 1.2 embarqué (ce système ne le gère pas nativement)"
                : "Chiffrement : TLS 1.2 du système";

            _engine = new AnnouncementEngine(_config);
            GpsPage.Initialize(_config, _engine);
            _maintenanceLink = new MaintenanceLink(HandleMaintenanceCommand, _config.MaintenancePort);
            _maintenanceLink.Start();
            _consoleLink = new ConsoleLink(() => _serial, () => _vehicleName);
            _consoleLink.PositionReceived += (latitude, longitude) => { _engine.PushPosition(latitude, longitude); _engine.PushServicePosition(latitude, longitude, _consoleLink.CurrentRoute()); };
            _consoleLink.Start();

            RefreshNetworkStatus();
            RefreshLiveInfo();
            var liveTimer = new DispatcherTimer { Interval = TimeSpan.FromSeconds(3) };
            liveTimer.Tick += (s, e) => RefreshLiveInfo();
            liveTimer.Start();
            Closed += (s, e) => liveTimer.Stop();
            NetworkChange.NetworkAvailabilityChanged += OnNetworkAvailabilityChanged;
            _syncTimer.Tick += (s, e) => StartSync(false);
            _positionTimer.Tick += (s, e) => ReportPosition();
            Closed += (s, e) =>
            {
                _syncTimer.Stop();
                _positionTimer.Stop();
                NetworkChange.NetworkAvailabilityChanged -= OnNetworkAvailabilityChanged;
                _maintenanceLink.Dispose();
                _consoleLink.Dispose();
                _engine.Dispose();
            };
            var startupNotice = UpdateInstaller.ConsumePendingResult(version);
            Loaded += (s, e) =>
            {
                _syncTimer.Start();
                _positionTimer.Start();
                var voiceTestTimer = new DispatcherTimer { Interval = TimeSpan.FromSeconds(10) };
                voiceTestTimer.Tick += (t, a) => PollVoiceTest();
                voiceTestTimer.Start();
                Closed += (c, d) => voiceTestTimer.Stop();
                var flashTimer = new DispatcherTimer { Interval = TimeSpan.FromSeconds(20) };
                flashTimer.Tick += (t, a) => PollFlashes();
                flashTimer.Start();
                Closed += (c, d) => flashTimer.Stop();
                var startupTimer = new System.Windows.Threading.DispatcherTimer { Interval = TimeSpan.FromSeconds(2) };
                startupTimer.Tick += (t, a) => { startupTimer.Stop(); _engine.PlayStartupAnnouncements(); };
                startupTimer.Start();
                StartSync(true, startupNotice);
            };
        }

        private volatile bool _voiceTestBusy;
        private volatile bool _flashBusy;
        private readonly HashSet<string> _flashShown = new HashSet<string>();

        // Flashs conducteur : lus à voix haute et affichés dans une fenêtre jusqu'à l'acquittement, qui est transmis au Gestionnaire.
        private void PollFlashes()
        {
            var serial = _serial;
            if (serial == null || _flashBusy) return;
            _flashBusy = true;
            double latitude, longitude;
            TimeSpan age;
            var hasPosition = _engine.TryGetLastPosition(out latitude, out longitude, out age) && age <= TimeSpan.FromMinutes(5);
            var inService = _consoleLink.CurrentRoute() != null;
            Task.Factory.StartNew(() =>
            {
                try
                {
                    var flashes = _identityClient.PollFlashes(serial, hasPosition ? latitude : (double?)null, hasPosition ? longitude : (double?)null, inService);
                    foreach (var flash in flashes)
                    {
                        var item = flash;
                        Dispatcher.BeginInvoke(new Action(() => ShowFlash(serial, item)));
                    }
                }
                catch (Exception) { }
                finally { _flashBusy = false; }
            });
        }

        private void ShowFlash(string serial, FlashItem flash)
        {
            if (string.IsNullOrEmpty(flash.Id) || !_flashShown.Add(flash.Id)) return;
            _engine.Announce(flash.Message);
            var text = new TextBlock { Text = flash.Message, TextWrapping = TextWrapping.Wrap, FontSize = 22, Margin = new Thickness(16) };
            var button = new Button { Content = "Acquitter", Margin = new Thickness(16), Padding = new Thickness(24, 8, 24, 8), HorizontalAlignment = HorizontalAlignment.Right, FontSize = 16, IsDefault = true };
            var panel = new DockPanel();
            DockPanel.SetDock(button, Dock.Bottom);
            panel.Children.Add(button);
            panel.Children.Add(text);
            var window = new Window
            {
                Title = "Flash conducteur", Content = panel, Width = 560, SizeToContent = SizeToContent.Height, MinHeight = 200,
                Topmost = true, WindowStartupLocation = WindowStartupLocation.CenterScreen, ShowInTaskbar = true,
            };
            button.Click += (s, e) =>
            {
                window.Close();
                Task.Factory.StartNew(() =>
                {
                    try { if (!_identityClient.AckFlash(serial, flash.Id)) _flashShown.Remove(flash.Id); }
                    catch (Exception) { _flashShown.Remove(flash.Id); }
                });
            };
            window.Show();
        }

        // Remonte la dernière position GPS (moins de 2 min) au Gestionnaire, sans bloquer l'interface.
        private void ReportPosition()
        {
            var serial = _serial;
            if (_positionBusy || serial == null) return;
            double latitude, longitude;
            TimeSpan age;
            if (!_engine.TryGetLastPosition(out latitude, out longitude, out age) || age > TimeSpan.FromMinutes(2)) return;
            _positionBusy = true;
            Task.Factory.StartNew(() =>
            {
                try { _identityClient.ReportPosition(serial, latitude, longitude); }
                catch (Exception) { }
                finally { _positionBusy = false; }
            });
        }

        // Test de voix demandé à distance depuis le Gestionnaire : le serveur remet le texte une seule fois.
        private void PollVoiceTest()
        {
            var serial = _serial;
            if (serial == null || _voiceTestBusy) return;
            _voiceTestBusy = true;
            Task.Factory.StartNew(() =>
            {
                try
                {
                    var text = _identityClient.PollVoiceTest(serial);
                    if (text != null) Dispatcher.BeginInvoke(new Action(() => _engine.SpeakTest(text)));
                }
                catch (Exception) { }
                finally { _voiceTestBusy = false; }
            });
        }

        private void OnNetworkAvailabilityChanged(object sender, NetworkAvailabilityEventArgs e)
        {
            var available = e.IsAvailable;
            Dispatcher.BeginInvoke(new Action(() =>
            {
                RefreshNetworkStatus();
                if (available) StartSync(false);
            }));
        }

        // Exécute une action sur le thread d'interface et attend sa fin (sans erreur si la fenêtre se ferme).
        private void Ui(Action action)
        {
            try
            {
                if (Dispatcher.HasShutdownStarted) return;
                Dispatcher.Invoke(action);
            }
            catch (TaskCanceledException)
            {
            }
        }

        // Lance le travail réseau hors du thread d'interface ; une seule synchronisation à la fois.
        private void StartSync(bool thenCheckUpdates, string startupNotice = null)
        {
            if (_syncBusy) return;
            _syncBusy = true;
            RefreshIdentityButton.IsEnabled = false;

            Task.Factory.StartNew(() =>
            {
                SyncWorker();
                if (thenCheckUpdates)
                {
                    CheckForUpdatesBlocking();
                    if (startupNotice != null) Ui(() => UpdateStatusText.Text = startupNotice + Environment.NewLine + UpdateStatusText.Text);
                }
            }).ContinueWith(task =>
            {
                var failure = task.Exception;
                Dispatcher.BeginInvoke(new Action(() =>
                {
                    _syncBusy = false;
                    RefreshIdentityButton.IsEnabled = true;
                    if (failure != null) IdentityStatusText.Text = "Synchronisation interrompue : " + failure.GetBaseException().Message;
                    // Des commandes viennent d'être exécutées : on remonte vite leur résultat au serveur.
                    if (_syncAgain)
                    {
                        _syncAgain = false;
                        StartSync(false);
                    }
                }));
            });
        }

        private void RefreshIdentityButton_Click(object sender, RoutedEventArgs e)
        {
            StartSync(false);
        }

        private void CopySerialButton_Click(object sender, RoutedEventArgs e)
        {
            if (_serial == null) return;
            try { Clipboard.SetText(_serial); IdentityStatusText.Text = "N° de série copié dans le presse-papiers."; }
            catch (Exception) { IdentityStatusText.Text = "Copie impossible : sélectionnez le numéro et utilisez Ctrl+C."; }
        }

        // Synchronisation avec le serveur : profil du véhicule, profil écran (avec ses images) et commandes du véhicule pilote.
        private void SyncWorker()
        {
            lock (_syncLock) SyncWorkerCore();
        }

        private void SyncWorkerCore()
        {
            if (!_serialRead)
            {
                _serial = DeviceIdentity.ReadSerial();
                _serialRead = true;
            }
            if (_serial == null)
            {
                Ui(() =>
                {
                    SerialBox.Text = "Illisible";
                    ProfileTitleText.Text = "N° de série introuvable";
                    ProfileDetailText.Text = "Le numéro de série de cet ordinateur est absent ou générique (valeur par défaut du constructeur) : il ne peut pas être rattaché à un véhicule.";
                    IdentityStatusText.Text = string.Empty;
                    StatusProfileText.Text = "Profil : indisponible";
                });
                return;
            }

            Ui(() =>
            {
                SerialBox.Text = _serial;
                CopySerialButton.IsEnabled = true;
            });

            if (!_cacheShown)
            {
                _cacheShown = true;
                var cached = UcIdentityStore.Load(_serial);
                if (cached != null)
                {
                    if (cached.Vehicle != null) _vehicleName = cached.Vehicle.Immat ?? cached.Vehicle.Parc ?? string.Empty;
                    _consoleLink.Update(cached);
                }
                Ui(() =>
                {
                    if (cached != null)
                    {
                        var shown = ContentSync.BuildScreenProfile(_config, _contentRevision) ?? cached.ScreenProfile;
                        ShowIdentity(cached, true, shown);
                        SimulatorPage.SetProfile(shown);
                        _screensRevision = cached.ScreenProfile != null ? cached.ScreenProfile.Revision : null;
                        ContentRevisionText.Text = DescribeContentRevision(_contentRevision);
                    }
                    else IdentityStatusText.Text = "Recherche du profil du véhicule...";
                });
            }

            try
            {
                var infovoxVoice = TtsEngine.FindInfovoxVoice();
                _identityClient.VoiceEngine = infovoxVoice != null ? "Infovox : " + infovoxVoice : "Infovox non détecté";
                List<PilotCommandResult> sent;
                lock (_resultsLock) sent = _pendingResults.ToList();

                var identity = _identityClient.Sync(_serial, _releaseVersion, _screensRevision, _contentRevision, sent);
                _consoleLink.SetOnline(true);
                lock (_resultsLock) foreach (var result in sent) _pendingResults.Remove(result);

                var contentApplied = ApplyPublishedContent(identity);

                // Les écrans du configurateur (révision publiée) priment sur le profil écran de l'URBEX.
                var screenProfile = ContentSync.BuildScreenProfile(_config, _contentRevision) ?? identity.ScreenProfile;
                var mediaIds = MediaCache.IdsOf(screenProfile).ToList();
                if (screenProfile != null && screenProfile == identity.ScreenProfile) MediaCache.Ensure(mediaIds);
                MediaCache.Prune(mediaIds);
                UcIdentityStore.Save(identity);
                if (identity.Vehicle != null) _vehicleName = identity.Vehicle.Immat ?? identity.Vehicle.Parc ?? string.Empty;
                _consoleLink.Update(identity);

                Ui(() =>
                {
                    _screensRevision = identity.ScreenProfile != null ? identity.ScreenProfile.Revision : null;
                    ContentRevisionText.Text = DescribeContentRevision(_contentRevision);
                    ShowIdentity(identity, false, screenProfile);
                    SimulatorPage.SetProfile(screenProfile);
                    _syncTimer.Interval = TimeSpan.FromSeconds(identity.IsPilot ? 15 : 60);
                    // Révision reçue après le démarrage : les annonces « à l'allumage » n'avaient alors rien à jouer.
                    if (contentApplied) _engine.PlayStartupAnnouncements();
                });

                var commands = identity.Commands ?? new List<PilotCommand>();
                foreach (var command in commands) ExecuteCommand(command);
                if (commands.Count > 0) _syncAgain = true;
            }
            catch (InternetUnavailableException)
            {
                _consoleLink.SetOnline(false);
                Ui(() =>
                {
                    if (_profileShown) return;
                    ProfileTitleText.Text = "Profil inconnu";
                    ProfileDetailText.Text = string.Empty;
                    IdentityStatusText.Text = "Hors connexion : le profil sera récupéré dès que Internet sera disponible.";
                    StatusProfileText.Text = "Profil : inconnu";
                });
            }
            catch (Exception exception)
            {
                Ui(() =>
                {
                    if (!_profileShown)
                    {
                        ProfileTitleText.Text = "Profil inconnu";
                        ProfileDetailText.Text = string.Empty;
                        StatusProfileText.Text = "Profil : inconnu";
                    }
                    IdentityStatusText.Text = "Identification impossible : " + exception.Message;
                });
            }
        }

        private void ExecuteCommand(PilotCommand command)
        {
            try
            {
                switch (command.Type)
                {
                    case "RELOAD":
                        Report(command, true, "Profil et écrans rechargés.");
                        break;
                    case "TEST_SCREEN":
                        Ui(() => SimulatorPage.ShowTestCard(60));
                        Report(command, true, "Mire de test affichée pendant 60 secondes.");
                        break;
                    case "TEST_SOUND":
                        Ui(() =>
                        {
                            var announcement = _config.Announcements.FirstOrDefault(item => item.Enabled && !string.IsNullOrEmpty(item.SoundFile));
                            if (announcement != null)
                            {
                                _engine.PlayTest(SaeivStore.ResolvePath(SaeivStore.SoundsFolder, announcement.SoundFile));
                                Report(command, true, "Annonce « " + announcement.Name + " » jouée.");
                            }
                            else
                            {
                                System.Media.SystemSounds.Exclamation.Play();
                                Report(command, true, "Aucune annonce configurée : son système joué.");
                            }
                        });
                        break;
                    case "CHECK_UPDATE":
                        if (!CheckForUpdatesBlocking())
                        {
                            string status = null;
                            Ui(() => status = UpdateStatusText.Text);
                            Report(command, false, "Vérification impossible : " + status);
                        }
                        else if (_availableUpdate == null)
                        {
                            Report(command, true, "Déjà à jour (version " + _releaseVersion + ").");
                        }
                        else
                        {
                            // Le logiciel se ferme pour s'installer : le résultat doit partir avant.
                            Report(command, true, "Version " + _availableUpdate.Version + " : installation lancée (autorisation administrateur requise sur le poste).");
                            FlushResults();
                            InstallAvailableUpdateBlocking();
                        }
                        break;
                    default:
                        Report(command, false, "Commande inconnue.");
                        break;
                }
            }
            catch (Exception exception)
            {
                Report(command, false, exception.Message);
            }
        }

        private void Report(PilotCommand command, bool success, string message)
        {
            lock (_resultsLock)
            {
                _pendingResults.Add(new PilotCommandResult
                {
                    Id = command.Id,
                    Status = success ? "DONE" : "FAILED",
                    Result = message != null && message.Length > 280 ? message.Substring(0, 280) : message,
                });
            }
        }

        private void FlushResults()
        {
            try
            {
                List<PilotCommandResult> sent;
                lock (_resultsLock) sent = _pendingResults.ToList();
                _identityClient.Sync(_serial, _releaseVersion, _screensRevision, _contentRevision, sent);
                lock (_resultsLock) foreach (var result in sent) _pendingResults.Remove(result);
            }
            catch (Exception)
            {
                // Les résultats restent en attente et partiront à la prochaine synchronisation.
            }
        }

        // Applique la révision de contenu publiée si elle diffère de celle déjà appliquée ; retourne true si de nouveaux contenus ont été installés.
        private bool ApplyPublishedContent(UcIdentity identity)
        {
            var published = identity.ContentRevision;
            if (string.IsNullOrEmpty(published) || published == _contentRevision) return false;
            try
            {
                var revision = ContentSync.Apply(_serial, _config);
                if (!ContentSync.LastHadContent)
                {
                    _contentNote = "La révision " + revision + " publiée ne contient AUCUN contenu : republiez-la depuis la Planification (serveur à jour).";
                    return false;
                }
                _contentRevision = revision;
                _contentNote = null;
                return true;
            }
            catch (Exception exception)
            {
                // La révision reste « non appliquée » : l'UC la déclare telle quelle au serveur et réessaie à la prochaine synchronisation.
                _contentNote = "Révision " + published + " non appliquée : " + exception.Message;
                return false;
            }
        }

        private void ShowIdentity(UcIdentity identity, bool fromCache, ScreenProfileInfo screenProfile)
        {
            _profileShown = true;
            _profileName = identity.IsPilot ? identity.PilotName : identity.Vehicle != null ? identity.Vehicle.Parc : null;
            if (identity.IsPilot)
            {
                ProfileTitleText.Text = identity.PilotName != null && identity.PilotName.StartsWith("Véhicule pilote", StringComparison.OrdinalIgnoreCase)
                    ? identity.PilotName
                    : "Véhicule pilote : " + identity.PilotName;
                ProfileDetailText.Text = "Ce PC est la borne de test d'Inéo RétroBus : il peut être piloté à distance depuis l'URBEX (mise à jour, test des annonces et des écrans).";
                StatusProfileText.Text = "Profil : pilote";
            }
            else if (!identity.Registered || identity.Vehicle == null)
            {
                ProfileTitleText.Text = "Poste non rattaché à un véhicule";
                ProfileDetailText.Text = "Dans l'URBEX, ouvrez Inéo RétroBus > Profils véhicules : cet UC apparaît dans « UC détectés ». Rattachez-le à son véhicule, puis actualisez ce profil.";
                StatusProfileText.Text = "Profil : non rattaché";
            }
            else
            {
                var vehicle = identity.Vehicle;
                ProfileTitleText.Text = "Profil " + vehicle.Parc;
                ProfileDetailText.Text = DescribeProfile(vehicle, identity.Profile);
                StatusProfileText.Text = "Profil : " + vehicle.Parc;
            }

            ScreenProfileText.Text = screenProfile == null
                ? "Profil écran : aucun"
                : "Profil écran : " + screenProfile.Name + " (" + (screenProfile.Screens == null ? 0 : screenProfile.Screens.Count) + " écran(s), révision " + screenProfile.Revision + ")";

            var startupCount = _config.Announcements.Count(item => item.Enabled && item.Trigger == AnnouncementTrigger.Startup);
            IdentityStatusText.Text = (fromCache
                ? "Dernier profil connu (vérifié le " + identity.CheckedAt + ")."
                : "Profil à jour (vérifié le " + identity.CheckedAt + ").")
                + " " + _config.Announcements.Count + " annonce(s) dont " + startupCount + " à l'allumage."
                + (_contentNote == null ? string.Empty : " " + _contentNote);
        }

        private static string DescribeContentRevision(string revision)
        {
            return "Révision de contenu : " + (string.IsNullOrEmpty(revision) ? "aucune publiée" : revision);
        }

        private static string DescribeProfile(UcVehicleInfo vehicle, UcProfileInfo profile)
        {
            var lines = new List<string>();
            var identification = string.Join(" ", new[] { vehicle.Marque, vehicle.Modele }.Where(part => !string.IsNullOrWhiteSpace(part)).ToArray());
            if (!string.IsNullOrWhiteSpace(vehicle.Immat)) identification += (identification.Length > 0 ? " — " : string.Empty) + vehicle.Immat;
            if (identification.Length > 0) lines.Add(identification);

            if (profile != null)
            {
                var characteristics = new List<string>();
                if (!string.IsNullOrWhiteSpace(profile.VehicleType)) characteristics.Add("Type : " + profile.VehicleType);
                if (profile.MaxSpeedKmh.HasValue) characteristics.Add("Vitesse max : " + profile.MaxSpeedKmh + " km/h");
                if (profile.LengthM.HasValue && profile.WidthM.HasValue && profile.HeightM.HasValue)
                {
                    characteristics.Add(string.Format("Dimensions : {0:0.##} × {1:0.##} × {2:0.##} m", profile.LengthM, profile.WidthM, profile.HeightM));
                }
                if (characteristics.Count > 0) lines.Add(string.Join(" · ", characteristics.ToArray()));
                if (!string.IsNullOrWhiteSpace(profile.Options)) lines.Add("Options : " + profile.Options);
            }
            return string.Join(Environment.NewLine, lines.ToArray());
        }

        // Appelé depuis un thread d'arrière-plan par la liaison de maintenance (Wi-Fi ou USB-USB).
        private MaintenanceReply HandleMaintenanceCommand(string command)
        {
            var reply = new MaintenanceReply { Ok = true, Version = _releaseVersion };
            if (command == MaintenanceProtocol.Ping) return reply;

            if (command == MaintenanceProtocol.Mirror)
            {
                byte[] png = null;
                Ui(() => png = SimulatorPage.CaptureSnapshot());
                reply.PngBase64 = Convert.ToBase64String(png);
                return reply;
            }

            if (command == MaintenanceProtocol.Update)
            {
                if (!CheckForUpdatesBlocking()) return MaintenanceReply.Failure(_updateDetail);
                var pending = _availableUpdate;
                if (pending == null)
                {
                    reply.Message = "UC déjà à jour (" + _releaseVersion + ").";
                    return reply;
                }
                Task.Factory.StartNew(() => InstallAvailableUpdateBlocking());
                reply.UpdateVersion = pending.Version;
                reply.Message = "Installation de la version " + pending.Version + " lancée : l'UC va redémarrer.";
                return reply;
            }

            if (command == MaintenanceProtocol.Restart)
            {
                reply.Message = "Redémarrage du logiciel de l'UC en cours.";
                Task.Factory.StartNew(() =>
                {
                    Thread.Sleep(1000);
                    try
                    {
                        // Le nouveau processus démarre après la fermeture de celui-ci (le délai évite le conflit d'instance unique).
                        var exe = Assembly.GetExecutingAssembly().Location;
                        Process.Start(new ProcessStartInfo
                        {
                            FileName = Environment.GetEnvironmentVariable("ComSpec") ?? "cmd.exe",
                            Arguments = "/c ping -n 5 127.0.0.1 >nul & start \"\" \"" + exe + "\"",
                            WorkingDirectory = Path.GetDirectoryName(exe),
                            UseShellExecute = false,
                            CreateNoWindow = true,
                        });
                    }
                    catch (Exception) { return; }
                    Ui(() => Application.Current.Shutdown());
                });
                return reply;
            }

            if (command == MaintenanceProtocol.Content)
            {
                // Synchronisation immédiate : récupère le profil, les images et le numéro de révision publié.
                try { SyncWorker(); }
                catch (Exception exception) { return MaintenanceReply.Failure("Synchronisation impossible : " + exception.Message); }
                reply.ContentRevision = _contentRevision;
                reply.ScreensRevision = _screensRevision;
                var reachable = NetworkInterface.GetIsNetworkAvailable();
                reply.Message = !reachable
                    ? "L'UC n'a pas accès à Internet : le contenu n'a pas pu être récupéré."
                    : !string.IsNullOrEmpty(_contentNote) ? _contentNote
                    : string.IsNullOrEmpty(_contentRevision) ? "Synchronisation faite : aucune révision de contenu appliquée." : "Contenu à jour : révision " + _contentRevision + ".";
                return reply;
            }

            var serial = _serial ?? DeviceIdentity.ReadSerial();
            var online = NetworkInterface.GetIsNetworkAvailable();
            double latitude, longitude;
            TimeSpan age;
            var hasPosition = _engine.TryGetLastPosition(out latitude, out longitude, out age);
            var positionFresh = hasPosition && age < TimeSpan.FromMinutes(2);
            var screensRevision = _screensRevision;
            var profileName = _profileName;

            reply.Serial = serial;
            reply.Hostname = Environment.MachineName;
            reply.DeviceTime = DateTimeOffset.Now.ToString("yyyy-MM-dd'T'HH:mm:sszzz");
            reply.TimeZone = TimeZoneInfo.Local.DisplayName;
            reply.HasPosition = hasPosition;
            reply.Latitude = latitude;
            reply.Longitude = longitude;
            reply.PositionAgeSeconds = hasPosition ? (int)age.TotalSeconds : 0;
            reply.Profile = profileName;
            reply.ScreensRevision = screensRevision;
            reply.ContentRevision = _contentRevision;
            reply.UpdateVersion = _updateVersion;
            reply.Statuses = new[]
            {
                Status("Connexion", online ? MaintenanceProtocol.Ok : MaintenanceProtocol.Ko, online ? "Réseau disponible." : "Pas de réseau."),
                Status("Mise à jour", _updateLevel, _updateDetail),
                Status("Contenu", screensRevision != null ? MaintenanceProtocol.Ok : MaintenanceProtocol.Ko,
                    (screensRevision != null ? "Profil écran chargé (révision " + screensRevision + ")." : "Aucun profil écran chargé.")
                    + " Révision de contenu : " + (string.IsNullOrEmpty(_contentRevision) ? "aucune" : _contentRevision) + "."),
                Status("Profil véhicule", profileName != null ? MaintenanceProtocol.Ok : MaintenanceProtocol.Ko,
                    profileName != null ? "Rattaché à " + profileName + "." : "UC non rattaché à un véhicule."),
                Status("GPS", positionFresh ? MaintenanceProtocol.Ok : MaintenanceProtocol.Ko,
                    positionFresh ? "Position reçue il y a " + (int)age.TotalSeconds + " s." : hasPosition ? "Dernière position trop ancienne." : "Aucune position reçue."),
                Status("Annonces", _engine.IsRunning ? MaintenanceProtocol.Ok : MaintenanceProtocol.Ko, _engine.Status),
            };
            return reply;
        }

        private static MaintenanceStatusItem Status(string name, string level, string detail)
        {
            return new MaintenanceStatusItem { Name = name, Level = level, Detail = detail };
        }

        // Adresses IPv4 des interfaces actives et dernière position GPS reçue par le moteur d'annonces.
        private void RefreshLiveInfo()
        {
            var addresses = new List<string>();
            try
            {
                foreach (var nic in NetworkInterface.GetAllNetworkInterfaces())
                {
                    if (nic.OperationalStatus != OperationalStatus.Up || nic.NetworkInterfaceType == NetworkInterfaceType.Loopback) continue;
                    foreach (var unicast in nic.GetIPProperties().UnicastAddresses)
                    {
                        if (unicast.Address.AddressFamily != System.Net.Sockets.AddressFamily.InterNetwork) continue;
                        addresses.Add(unicast.Address + " (" + nic.Name + ")");
                    }
                }
            }
            catch (Exception) { }
            IpAddressText.Text = "Adresse IP : " + (addresses.Count == 0 ? "aucune connexion" : string.Join(", ", addresses.ToArray()));

            double latitude, longitude;
            TimeSpan age;
            GpsPositionText.Text = _engine != null && _engine.TryGetLastPosition(out latitude, out longitude, out age)
                ? string.Format(System.Globalization.CultureInfo.InvariantCulture, "Position GPS : {0:0.00000}, {1:0.00000} (il y a {2} s)", latitude, longitude, (int)age.TotalSeconds)
                : "Position GPS : aucune position reçue";
        }

        private void RefreshNetworkStatus()
        {
            var online = NetworkInterface.GetIsNetworkAvailable();
            StatusNetworkText.Text = online ? "Réseau : connecté" : "Réseau : connexion perdue";
            SimulatorPage.SetConnectionState(online);
        }

        private void CheckUpdateButton_Click(object sender, RoutedEventArgs e)
        {
            Task.Factory.StartNew(() => CheckForUpdatesBlocking());
        }

        // Retourne false si la vérification elle-même a échoué (réseau, serveur…). À appeler hors du thread d'interface.
        private bool CheckForUpdatesBlocking()
        {
            lock (_updateLock)
            {
                Ui(() =>
                {
                    CheckUpdateButton.IsEnabled = false;
                    InstallUpdateButton.IsEnabled = false;
                    _availableUpdate = null;
                    _updateLevel = MaintenanceProtocol.Unknown;
                    _updateDetail = "Vérification en cours.";
                    _updateVersion = null;
                    InternetStatusText.Text = "Vérification de la connexion Internet...";
                    UpdateStatusText.Text = string.Empty;
                });

                try
                {
                    var result = _updateClient.CheckForUpdate();
                    if (!result.UpdateAvailable)
                    {
                        _updateLevel = MaintenanceProtocol.Ok;
                        _updateDetail = "Logiciel à jour (" + _releaseVersion + ").";
                        Ui(() =>
                        {
                            InternetStatusText.Text = "Connexion Internet : disponible";
                            UpdateStatusText.Text = "Le logiciel est à jour.";
                        });
                        return true;
                    }

                    _updateLevel = MaintenanceProtocol.Warn;
                    _updateVersion = result.Update.Version;
                    _updateDetail = "Version " + result.Update.Version + " disponible, non installée.";
                    Ui(() =>
                    {
                        _availableUpdate = result.Update;
                        InternetStatusText.Text = "Connexion Internet : disponible";
                        UpdateStatusText.Text = string.IsNullOrWhiteSpace(result.Update.ReleaseNotes)
                            ? string.Format("Version {0} disponible.", result.Update.Version)
                            : string.Format("Version {0} disponible : {1}", result.Update.Version, result.Update.ReleaseNotes);
                        InstallUpdateButton.IsEnabled = true;
                    });
                    return true;
                }
                catch (InternetUnavailableException)
                {
                    _updateLevel = MaintenanceProtocol.Ko;
                    _updateDetail = "Pas de connexion Internet pour vérifier les mises à jour.";
                    Ui(() =>
                    {
                        InternetStatusText.Text = "Connexion Internet : indisponible";
                        UpdateStatusText.Text = "Les services embarqués restent disponibles localement. Nouvelle vérification au prochain démarrage.";
                    });
                    return false;
                }
                catch (Exception exception)
                {
                    _updateLevel = MaintenanceProtocol.Ko;
                    _updateDetail = "Recherche de mise à jour impossible : " + exception.Message;
                    Ui(() =>
                    {
                        InternetStatusText.Text = "Connexion Internet : disponible";
                        UpdateStatusText.Text = string.Format("La recherche de mise à jour a échoué : {0}", exception.Message);
                    });
                    return false;
                }
                finally
                {
                    Ui(() => CheckUpdateButton.IsEnabled = true);
                }
            }
        }

        private void InstallUpdateButton_Click(object sender, RoutedEventArgs e)
        {
            Task.Factory.StartNew(() => InstallAvailableUpdateBlocking());
        }

        private void InstallAvailableUpdateBlocking()
        {
            var update = _availableUpdate;
            if (update == null) return;

            Ui(() =>
            {
                InstallUpdateButton.IsEnabled = false;
                CheckUpdateButton.IsEnabled = false;
                UpdateStatusText.Text = "Téléchargement et vérification de la mise à jour...";
            });
            try
            {
                update = _updateClient.Latest(update);
                var installerPath = _updateClient.DownloadAndVerifyInstaller(update);
                Ui(() => UpdateStatusText.Text = "Installation en cours : le logiciel va redémarrer tout seul.");
                UpdateInstaller.Launch(installerPath, update.Version);
                Ui(() => Application.Current.Shutdown());
            }
            catch (Exception exception)
            {
                Ui(() =>
                {
                    UpdateStatusText.Text = exception is OperationCanceledException
                        ? exception.Message
                        : string.Format("La mise à jour n'a pas été installée : {0}", exception.Message);
                    CheckUpdateButton.IsEnabled = true;
                    InstallUpdateButton.IsEnabled = true;
                });
            }
        }
    }
}
