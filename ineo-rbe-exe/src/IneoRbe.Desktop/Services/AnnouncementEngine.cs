using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Windows;
using System.Windows.Media;

namespace IneoRbe.Desktop.Services
{
    // Diffuse les annonces dont le point GPS (ou la pré-annonce) est atteint.
    public sealed class AnnouncementEngine : IDisposable
    {
        private readonly SaeivConfig _config;
        private readonly MediaPlayer _player = new MediaPlayer();
        private sealed class Playback
        {
            public string Path;
            public TtsNorm Norm;
            public int PauseMs;
        }
        private readonly Queue<Playback> _queue = new Queue<Playback>();
        private readonly System.Windows.Threading.DispatcherTimer _pauseTimer = new System.Windows.Threading.DispatcherTimer();
        private int _playbackGeneration;
        private void Enqueue(string path) { _queue.Enqueue(new Playback { Path = path }); }
        private readonly HashSet<string> _inside = new HashSet<string>();
        private GpsSource _source;
        private bool _playing;
        private bool _startupPlayed;
        private readonly System.Windows.Threading.DispatcherTimer _exceptionalTimer = new System.Windows.Threading.DispatcherTimer { Interval = TimeSpan.FromSeconds(15) };
        private readonly Dictionary<string, DateTime> _exceptionalLastPlayed = new Dictionary<string, DateTime>();
        private string _activeLine;

        // Ligne en service (id ou nom), transmise par la console du véhicule ; null = inconnue.
        // Sans ligne connue, seuls les messages exceptionnels « partout » sont lus.
        public void SetActiveLine(string line)
        {
            _activeLine = string.IsNullOrEmpty(line) ? null : line;
        }

        private LineConfig ActiveLineConfig()
        {
            if (_activeLine == null) return null;
            var found = _config.Lines == null ? null : _config.Lines.FirstOrDefault(l => string.Equals(l.Id, _activeLine, StringComparison.OrdinalIgnoreCase))
                ?? _config.Lines.FirstOrDefault(l => string.Equals(l.Name, _activeLine, StringComparison.OrdinalIgnoreCase));
            // Ligne absente des lignes publiées : on la désigne par son nom pour que les messages « lignes » la reconnaissent quand même.
            return found ?? new LineConfig { Id = _activeLine, Name = _activeLine };
        }

        // Lit chaque message exceptionnel actif et concerné, puis le relit toutes les N minutes.
        private void PlayDueExceptional()
        {
            if (_config.Exceptional == null || _config.Exceptional.Count == 0) return;
            var now = DateTime.Now;
            var line = ActiveLineConfig();
            foreach (var message in _config.Exceptional.ToList())
            {
                if (!message.Enabled || string.IsNullOrEmpty(message.Text) || !message.IsActiveAt(now) || !message.Concerns(line)) continue;
                DateTime last;
                if (_exceptionalLastPlayed.TryGetValue(message.Id, out last) && now - last < TimeSpan.FromMinutes(Math.Max(1, message.IntervalMinutes))) continue;
                _exceptionalLastPlayed[message.Id] = now;
                Enqueue(TtsPrefix + message.SpokenText(line));
            }
            PlayNext();
        }

        public AnnouncementEngine(SaeivConfig config)
        {
            _config = config;
            _pauseTimer.Tick += (s, e) => { _pauseTimer.Stop(); _playing = false; PlayNext(); };
            _exceptionalTimer.Tick += OnExceptionalTick;
            _exceptionalTimer.Start();
            Status = "Diffusion automatique arrêtée.";
            _player.MediaEnded += (s, e) => { _playing = false; PlayNext(); };
            _player.MediaFailed += (s, e) =>
            {
                SetStatus("Lecture impossible : " + (e.ErrorException != null ? e.ErrorException.Message : "fichier audio illisible."));
                _playing = false;
                PlayNext();
            };
        }

        public event EventHandler StatusChanged;
        public string Status { get; private set; }
        public bool IsRunning { get { return _source != null; } }

        public void Start()
        {
            if (_source != null) return;
            _inside.Clear();

            _source = GpsSettings.Resolve(_config.GpsSource) == GpsSettings.Serial
                ? (GpsSource)new SerialGpsSource(_config.GpsPort, _config.GpsBaud)
                : new WindowsGpsSource();
            _source.PositionChanged += OnPositionChanged;
            _source.StatusChanged += OnSourceStatusChanged;
            SetStatus("Diffusion automatique active : en attente de position GPS.");
            _source.Start();
        }

        private void OnExceptionalTick(object sender, EventArgs e) { PlayDueExceptional(); }

        // Annonces « à l'allumage » : jouées une seule fois par lancement du logiciel, même sans diffusion GPS.
        // Tant qu'aucune n'a pu être jouée (configuration pas encore reçue), un nouvel appel reste possible.
        public void PlayStartupAnnouncements()
        {
            if (_startupPlayed) return;
            var found = 0;
            var missing = 0;
            foreach (var announcement in _config.Announcements.ToList())
            {
                if (!announcement.Enabled || announcement.Trigger != AnnouncementTrigger.Startup) continue;
                if (string.IsNullOrEmpty(announcement.SoundFile) && !string.IsNullOrEmpty(announcement.Text))
                {
                    found++;
                    Enqueue(QueueItemOf(announcement));
                    continue;
                }
                var path = SaeivStore.ResolvePath(SaeivStore.SoundsFolder, announcement.SoundFile);
                if (path == null || !File.Exists(path)) { missing++; continue; }
                found++;
                Enqueue(path);
            }
            if (found == 0)
            {
                SetStatus(missing > 0
                    ? "Annonce à l'allumage : fichier audio introuvable sur cette UC ("+ missing + ")." 
                    : "Aucune annonce à l'allumage dans la configuration de cette UC.");
                return;
            }
            SetStatus("Annonce à l'allumage en cours de lecture.");
            _startupPlayed = true;
            PlayNext();
        }

        public void Stop()
        {
            var source = _source;
            _source = null;
            if (source != null)
            {
            source.PositionChanged -= OnPositionChanged;
            source.StatusChanged -= OnSourceStatusChanged;
            source.Dispose();
            }
            _playbackGeneration++;
            _pauseTimer.Stop();
            _queue.Clear();
            _player.Stop();
            TtsEngine.Cancel();
            _playing = false;
            SetStatus("Diffusion automatique arrêtée.");
        }

        // Applique un changement de source GPS (type, port, vitesse) sans désactiver la diffusion.
        public void Restart()
        {
            if (_source == null) return;
            Stop();
            Start();
        }

        public void PlayTest(string path)
        {
            if (path == null || !File.Exists(path))
            {
                SetStatus("Fichier audio introuvable.");
                return;
            }
            _queue.Clear();
            Enqueue(path);
            _playing = false;
            PlayNext();
        }

        public void Dispose()
        {
            Stop();
            _exceptionalTimer.Stop();
            _player.Close();
        }

        // Les sources GPS notifient depuis leurs propres threads : tout repasse par le thread d'interface.
        private void OnSourceStatusChanged(string status)
        {
            Dispatch(() => SetStatus(status));
        }

        private readonly object _positionLock = new object();
        private double _lastLatitude;
        private double _lastLongitude;
        private DateTime _lastFixUtc = DateTime.MinValue;

        // Dernière position reçue, pour l'outil Maintenance. Retourne false tant qu'aucun point n'a été reçu.
        public bool TryGetLastPosition(out double latitude, out double longitude, out TimeSpan age)
        {
            lock (_positionLock)
            {
                latitude = _lastLatitude;
                longitude = _lastLongitude;
                age = DateTime.UtcNow - _lastFixUtc;
                return _lastFixUtc != DateTime.MinValue;
            }
        }

        // Position fournie par la console du véhicule (source GPS de l'UC) : mémorisée, et évaluée si la diffusion automatique est active.
        public void PushPosition(double latitude, double longitude)
        {
            OnPositionChanged(latitude, longitude);
        }

        private const double ArriveMeters = 80;
        private string _routeKey;
        private int _routeNext;
        private bool _routeIntro;

        private static string CityOf(ConsoleStop stop)
        {
            if (!string.IsNullOrEmpty(stop.SpokenCity)) return stop.SpokenCity.Trim();
            if (!string.IsNullOrEmpty(stop.City)) return stop.City.Trim();
            var label = stop.Label ?? string.Empty;
            var cut = label.IndexOf(" – ", StringComparison.Ordinal);
            return cut >= 0 ? label.Substring(0, cut).Trim() : string.Empty;
        }

        private static string PlaceOf(ConsoleStop stop)
        {
            if (!string.IsNullOrEmpty(stop.Spoken)) return stop.Spoken.Trim();
            var label = stop.Label ?? string.Empty;
            var cut = label.IndexOf(" – ", StringComparison.Ordinal);
            return cut >= 0 ? label.Substring(cut + 3).Trim() : label;
        }

        private bool _routePending;

        // Annonces du service en cours : ligne à la prise de service, « prochain arrêt » à PreAnnounceMeters de l'arrêt (réglage Normes), terminus à la fin.
        // Indépendant de la diffusion GPS : la position vient de la console (ou de la simulation du Gestionnaire).
        public void PushServicePosition(double latitude, double longitude, ActiveRoute route)
        {
            Dispatch(() =>
            {
                _lastRoute = route;
                _activeLine = route == null || string.IsNullOrEmpty(route.Line) ? null : route.Line;
                if (route == null) { _routeKey = null; return; }
                var norm = _config.Norms != null ? _config.Norms.Tts : null;
                var texts = norm != null && norm.Texts != null ? norm.Texts : new TtsTexts();
                var preMeters = norm != null ? Math.Max(norm.PreAnnounceMeters, (int)ArriveMeters) : 150;
                if (route.Key != _routeKey)
                {
                    _moduleBefore.Clear(); _moduleArrival.Clear();
                    _routeKey = route.Key; _routeNext = route.StartIndex; _routeIntro = false; _routePending = true;
                    SetStatus("Service en cours : " + route.Line + " vers " + route.Destination + " (" + route.Stops.Count + " arrêts).");
                }
                var stops = route.Stops;
                if (_config.AnnouncementModules.Enabled)
                {
                    PlayModules(latitude, longitude, route);
                    return;
                }
                if (_routeNext >= stops.Count) return;
                if (!_routeIntro)
                {
                    _routeIntro = true;
                    // Destination = terminus lu comme « ville arrêt » (prononciation personnalisée comprise).
                    var last = stops[stops.Count - 1];
                    var city = CityOf(last);
                    var place = PlaceOf(last);
                    var destination = string.IsNullOrEmpty(city) ? place : city + " " + place;
                    Speak(TtsEngine.Fill(texts.Line, route.Line, string.IsNullOrWhiteSpace(destination) ? route.Destination : destination, place, string.Empty, city));
                }
                var reached = -1;
                for (var i = _routeNext; i < stops.Count; i++)
                    if (DistanceMeters(latitude, longitude, stops[i].Lat, stops[i].Lng) <= ArriveMeters) reached = i;
                if (reached >= 0)
                {
                    _routeNext = reached + 1;
                    _routePending = true;
                    if (_routeNext >= stops.Count)
                    {
                        Speak(TtsEngine.Fill(texts.Terminus, route.Line, route.Destination, PlaceOf(stops[reached]), string.Empty, CityOf(stops[reached])));
                        return;
                    }
                }
                if (_routePending && (DistanceMeters(latitude, longitude, stops[_routeNext].Lat, stops[_routeNext].Lng) <= preMeters || (norm != null && norm.PreAnnounceMeters <= 0)))
                {
                    _routePending = false;
                    Speak(TtsEngine.Fill(texts.NextStop, route.Line, route.Destination, PlaceOf(stops[_routeNext]), string.Empty, CityOf(stops[_routeNext])));
                }
            });
        }

        private void Speak(string text)
        {
            if (string.IsNullOrEmpty(text)) return;
            SetStatus("Annonce : " + text);
            Enqueue(TtsPrefix + text);
            PlayNext();
        }

        private void OnPositionChanged(double latitude, double longitude)
        {
            lock (_positionLock)
            {
                _lastLatitude = latitude;
                _lastLongitude = longitude;
                _lastFixUtc = DateTime.UtcNow;
            }
            Dispatch(() =>
            {
                if (_source == null) return;
                Evaluate(latitude, longitude);
            });
        }

        private void Evaluate(double latitude, double longitude)
        {
            foreach (var announcement in _config.Announcements.ToList())
            {
                if (!announcement.Enabled || announcement.Trigger == AnnouncementTrigger.Startup) continue;
                if (string.IsNullOrEmpty(announcement.SoundFile) && string.IsNullOrEmpty(announcement.Text)) continue;
                var distance = DistanceMeters(latitude, longitude, announcement.Latitude, announcement.Longitude);
                if (distance <= announcement.DistanceMeters)
                {
                    if (_inside.Add(announcement.Id))
                    {
                        Enqueue(QueueItemOf(announcement));
                        PlayNext();
                    }
                }
                else if (distance > announcement.DistanceMeters * 1.5 + 10)
                {
                    // Le point se réarme une fois le bus suffisamment éloigné.
                    _inside.Remove(announcement.Id);
                }
            }
        }

        private const string TtsPrefix = "tts:";

        // Un fichier son prime ; sans fichier, le texte est lu par la voix embarquée.
        private string QueueItemOf(Announcement announcement)
        {
            return string.IsNullOrEmpty(announcement.SoundFile)
                ? TtsPrefix + ExpandText(announcement)
                : SaeivStore.ResolvePath(SaeivStore.SoundsFolder, announcement.SoundFile);
        }

        private ActiveRoute _lastRoute;

        // Variables {ligne} {destination} {arret} {ville} d'une annonce : l'arrêt du service en cours le plus proche du point de l'annonce
        // (ou le prochain arrêt), avec sa prononciation personnalisée. Sans service en cours, elles sont retirées plutôt que lues telles quelles.
        private string ExpandText(Announcement announcement)
        {
            var text = announcement.Text ?? string.Empty;
            if (text.IndexOf('{') < 0) return text;
            var route = _lastRoute;
            ConsoleStop stop = null;
            if (route != null && route.Stops != null && route.Stops.Count > 0)
            {
                if (announcement.Latitude != 0 || announcement.Longitude != 0)
                {
                    var best = double.MaxValue;
                    foreach (var candidate in route.Stops)
                    {
                        var d = DistanceMeters(announcement.Latitude, announcement.Longitude, candidate.Lat, candidate.Lng);
                        if (d < best) { best = d; stop = candidate; }
                    }
                }
                if (stop == null) stop = route.Stops[Math.Max(0, Math.Min(_routeNext, route.Stops.Count - 1))];
            }
            return TtsEngine.Fill(text, route == null ? string.Empty : route.Line, route == null ? string.Empty : route.Destination,
                stop == null ? string.Empty : PlaceOf(stop), string.Empty, stop == null ? string.Empty : CityOf(stop)).Trim();
        }

        // Lecture d'un texte libre (flash conducteur) à la suite des annonces en cours.
        public void Announce(string text)
        {
            Dispatch(() => Speak(text));
        }

        public void SpeakTest(string text)
        {
            _queue.Clear();
            Enqueue(TtsPrefix + text);
            _playing = false;
            PlayNext();
        }

        private void PlayNext()
        {
            if (_playing) return;
            while (_queue.Count > 0)
            {
                var item = _queue.Dequeue();
                if (item.PauseMs > 0)
                {
                    _playing = true; _pauseTimer.Interval = TimeSpan.FromMilliseconds(item.PauseMs); _pauseTimer.Start(); return;
                }
                var path = item.Path;
                if (path != null && path.StartsWith(TtsPrefix, StringComparison.Ordinal))
                {
                    var norm = item.Norm ?? (_config.Norms != null ? _config.Norms.Tts : null);
                    if (norm != null && !norm.Enabled) continue;
                    _playing = true;
                    var generation = _playbackGeneration;
                    TtsEngine.Speak(path.Substring(TtsPrefix.Length), norm, error => Dispatch(() =>
                    {
                        if (generation != _playbackGeneration) return;
                        if (error != null) SetStatus("Voix embarquée : " + error);
                        _playing = false;
                        PlayNext();
                    }));
                    return;
                }
                if (!File.Exists(path)) { SetStatus("Fichier audio introuvable : " + path); continue; }
                _playing = true;
                _player.Open(new Uri(path));
                _player.Play();
                return;
            }
        }

        private readonly HashSet<int> _moduleBefore = new HashSet<int>();
        private readonly HashSet<int> _moduleArrival = new HashSet<int>();

        private void PlayModules(double latitude, double longitude, ActiveRoute route)
        {
            var modules = _config.AnnouncementModules;
            if (_routeNext < 0 || _routeNext >= route.Stops.Count) return;
            var line = modules.Lines.FirstOrDefault(l => l.Line == route.Line && l.Direction == route.Direction);
            // Annonces effectives de ce sens : les siennes s'il est personnalisé, sinon le modèle général.
            var lineSet = line == null ? null : modules.ResolveLine(line);
            if (!_routeIntro && lineSet != null)
            {
                _routeIntro = true;
                var first = route.Stops[_routeNext];
                var introStop = new StopAnnouncement { Line = route.Line, Direction = route.Direction, StopText = PlaceOf(first), City = CityOf(first), LineText = line.LineText, DirectionText = line.Destination };
                if (lineSet.Intro.Enabled) QueueSequence(lineSet.Intro, introStop);
            }
            // La console peut être recalée après un arrêt manqué : reprendre au point atteint.
            for (var candidate = _routeNext + 1; candidate < route.Stops.Count; candidate++)
            {
                var point = route.Stops[candidate];
                var setting = modules.Find(route.Line, point.City, point.Label, point.Lat, point.Lng, route.Direction);
                var arrivalSetting = setting == null ? null : modules.Sequence(setting, true);
                var radius = arrivalSetting != null && arrivalSetting.Enabled ? arrivalSetting.DistanceMeters : ArriveMeters;
                if (DistanceMeters(latitude, longitude, point.Lat, point.Lng) <= radius) { _routeNext = candidate; break; }
            }
            var index = _routeNext;
            var stop = route.Stops[index];
            var configured = modules.Find(route.Line, stop.City, stop.Label, stop.Lat, stop.Lng, route.Direction);
            var distance = DistanceMeters(latitude, longitude, stop.Lat, stop.Lng);
            if (configured == null)
            {
                // Un arrêt non configuré conserve l'annonce de norme, même sur une ligne partiellement migrée.
                var norm = _config.Norms.Tts;
                if (distance <= Math.Max(80, norm.PreAnnounceMeters) && _moduleBefore.Add(index))
                    Speak(TtsEngine.Fill(norm.Texts.NextStop, route.Line, route.Destination, PlaceOf(stop), "", CityOf(stop)));
                if (distance <= ArriveMeters) _routeNext++;
                PlayNext();
                return;
            }
            var before = modules.Sequence(configured, false);
            var arrival = modules.Sequence(configured, true);
            if (before.Enabled && (before.DistanceMeters == 0 || distance <= before.DistanceMeters) && _moduleBefore.Add(index)) QueueSequence(before, configured);
            if (distance <= (arrival.Enabled ? arrival.DistanceMeters : ArriveMeters))
            {
                if (arrival.Enabled && _moduleArrival.Add(index)) QueueSequence(arrival, configured);
                if (lineSet != null)
                {
                    if (lineSet.Welcome.Enabled) QueueSequence(lineSet.Welcome, configured);
                    if (index == route.Stops.Count - 1 && lineSet.Terminus.Enabled) QueueSequence(lineSet.Terminus, configured);
                }
                _routeNext++;
            }
            PlayNext();
        }

        private void QueueSequence(AnnouncementSequence sequence, StopAnnouncement stop)
        {
            var modules = _config.AnnouncementModules;
            foreach (var block in sequence.PlaybackBlocks(b => modules.Text(b, stop)))
            {
                if (block.Kind == "PAUSE") { if (block.PauseMs > 0) _queue.Enqueue(new Playback { PauseMs = block.PauseMs }); continue; }
                var text = modules.Text(block, stop);
                if (block.Kind == "EXISTING")
                {
                    var existing = _config.Announcements.FirstOrDefault(a => a.Id == block.AnnouncementId);
                    if (existing == null) { SetStatus("Bloc : annonce existante introuvable."); continue; }
                    if (!string.IsNullOrEmpty(existing.SoundFile))
                    {
                        var path = SaeivStore.ResolvePath(SaeivStore.SoundsFolder, existing.SoundFile);
                        if (path == null || !File.Exists(path)) SetStatus("Bloc : fichier audio introuvable.");
                        else Enqueue(path);
                        continue;
                    }
                    text = TtsEngine.Fill(existing.Text, modules.LineTextOf(stop), modules.DirectionTextOf(stop), stop.StopText, "", stop.City);
                }
                if (string.IsNullOrWhiteSpace(text)) continue;
                var norm = _config.Norms.Tts;
                _queue.Enqueue(new Playback { Path = TtsPrefix + text, Norm = new TtsNorm {
                    Enabled = norm.Enabled, Engine = norm.Engine, Voice = norm.Voice, Volume = norm.Volume, Rate = block.Rate, Pitch = block.Pitch
                } });
            }
        }

        private static void Dispatch(Action action)
        {
            var dispatcher = Application.Current != null ? Application.Current.Dispatcher : null;
            if (dispatcher == null || dispatcher.CheckAccess()) action();
            else dispatcher.BeginInvoke(action);
        }

        private void SetStatus(string status)
        {
            Status = status;
            var handler = StatusChanged;
            if (handler != null) handler(this, EventArgs.Empty);
        }

        public static double DistanceMeters(double lat1, double lon1, double lat2, double lon2)
        {
            const double EarthRadius = 6371000;
            var dLat = ToRadians(lat2 - lat1);
            var dLon = ToRadians(lon2 - lon1);
            var a = Math.Sin(dLat / 2) * Math.Sin(dLat / 2)
                + Math.Cos(ToRadians(lat1)) * Math.Cos(ToRadians(lat2)) * Math.Sin(dLon / 2) * Math.Sin(dLon / 2);
            return EarthRadius * 2 * Math.Atan2(Math.Sqrt(a), Math.Sqrt(1 - a));
        }

        private static double ToRadians(double degrees) { return degrees * Math.PI / 180; }
    }
}
