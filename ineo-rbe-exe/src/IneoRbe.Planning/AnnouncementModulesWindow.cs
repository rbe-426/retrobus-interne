using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Runtime.Serialization.Json;
using System.Text;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using IneoRbe.Desktop.Services;

namespace IneoRbe.Planning
{
    // Annonces par blocs : modèle général, puis ligne / sens, puis exception d'arrêt.
    public sealed class AnnouncementModulesWindow : Window
    {
        private readonly AnnouncementModules _modules;
        private readonly SaeivConfig _config;
        private readonly ListBox _stops = new ListBox { MinHeight = 200, Margin = new Thickness(0, 4, 0, 8) };
        private readonly ComboBox _lines = new ComboBox { MinWidth = 220 };
        private readonly ComboBox _direction = new ComboBox { ItemsSource = new[] { "ALLER", "RETOUR" }, SelectedIndex = 0, MinWidth = 160 };
        private readonly TextBox _traffic = new TextBox { MaxLength = 800, AcceptsReturn = true, Height = 60, TextWrapping = TextWrapping.Wrap, Margin = new Thickness(0, 3, 0, 0) };
        private readonly TextBlock _lineState = Ui.Text(string.Empty, 12, false, Ui.Muted);
        private readonly TextBlock _dirty = Ui.Text(string.Empty, 12, true, Ui.Red);
        // Arrêts de chaque ligne / sens dans l'ordre du parcours.
        private readonly Dictionary<string, List<StopRow>> _routes = new Dictionary<string, List<StopRow>>();
        private List<StopAnnouncement> _visible = new List<StopAnnouncement>();
        private readonly string _saved;
        private string _line;
        private bool _loading;

        public static T Copy<T>(T value)
        {
            var serializer = new DataContractJsonSerializer(typeof(T));
            using (var stream = new MemoryStream())
            {
                serializer.WriteObject(stream, value);
                stream.Position = 0;
                return (T)serializer.ReadObject(stream);
            }
        }

        public static string Snapshot<T>(T value)
        {
            using (var stream = new MemoryStream())
            {
                new DataContractJsonSerializer(typeof(T)).WriteObject(stream, value);
                return Encoding.UTF8.GetString(stream.ToArray());
            }
        }

        public static object ToJson(AnnouncementModules value) { return Json.Parse(Snapshot(value)); }

        private static string RouteKey(string line, string direction) { return line + "\n" + direction; }

        private static TextBlock Section(string text)
        {
            var title = Ui.Text(text, 14, true, Ui.Carbon);
            title.Margin = new Thickness(0, 14, 0, 6);
            return title;
        }

        private static StackPanel Field(string label, UIElement control)
        {
            var field = new StackPanel { Margin = new Thickness(0, 0, 14, 6) };
            field.Children.Add(Ui.Text(label, 11, true, Ui.Muted));
            field.Children.Add(control);
            return field;
        }

        public AnnouncementModulesWindow(Window owner, SaeivConfig config, List<object> lines, Func<bool> save)
        {
            Owner = owner; Title = "Annonces sonores par blocs — " + Ui.AppName;
            Width = 920; Height = Math.Min(760, SystemParameters.WorkArea.Height); MinWidth = 680; MinHeight = 520;
            Background = Brushes.White; WindowStartupLocation = WindowStartupLocation.CenterOwner;
            _config = config;
            _modules = Copy(config.AnnouncementModules);
            SyncLines(lines);
            _saved = Snapshot(_modules);

            var root = new DockPanel { Margin = new Thickness(20) };
            _dirty.VerticalAlignment = VerticalAlignment.Center;
            var bottom = Ui.Toolbar(Ui.Button("Enregistrer", (s, e) =>
            {
                var old = config.AnnouncementModules;
                config.AnnouncementModules = _modules;
                if (save()) DialogResult = true;
                else config.AnnouncementModules = old;
            }, true), Ui.Button("Annuler", (s, e) => Close()), _dirty);
            bottom.Margin = new Thickness(0, 10, 0, 0);
            DockPanel.SetDock(bottom, Dock.Bottom); root.Children.Add(bottom);

            var panel = new StackPanel();
            panel.Children.Add(Ui.Title("Assemblage des annonces sonores"));
            panel.Children.Add(Ui.Text("Le modèle général s'applique à toutes les lignes. Une ligne / un sens peut avoir ses propres annonces, et un arrêt peut faire exception. Sans bloc Pause, les lectures s'enchaînent.", 12, false, Ui.Muted));
            var enabled = new CheckBox { Content = "Activer les annonces par blocs pour ce profil véhicule (sinon l'UC garde les annonces classiques)", IsChecked = _modules.Enabled, Margin = new Thickness(0, 12, 0, 0) };
            enabled.Click += (s, e) => { _modules.Enabled = enabled.IsChecked == true; UpdateState(); };
            panel.Children.Add(enabled);

            panel.Children.Add(Section("1. Modèle général"));
            panel.Children.Add(Ui.Toolbar(Ui.Button("Configurer le modèle général…", (s, e) =>
            {
                var example = new StopAnnouncement { StopText = "Gare centrale", LineText = "402", DirectionText = "Centre-ville", Line = _line };
                new AnnouncementBlocksWindow(this, _config, _modules, example, null, true).ShowDialog();
                Refresh(true);
            })));

            panel.Children.Add(Section("2. Ligne et sens"));
            var pick = new WrapPanel();
            pick.Children.Add(Field("Ligne", _lines));
            pick.Children.Add(Field("Sens", _direction));
            panel.Children.Add(pick);
            _lineState.Margin = new Thickness(0, 0, 0, 8);
            panel.Children.Add(_lineState);
            panel.Children.Add(Ui.Toolbar(Ui.Button("Configurer les annonces de cette ligne / ce sens…", (s, e) =>
            {
                var line = CurrentLine();
                if (line == null) { Ui.Error("Sélectionnez une ligne et un sens."); return; }
                var example = new StopAnnouncement
                {
                    Line = line.Line, Direction = line.Direction, LineText = line.LineText, DirectionText = line.Destination,
                    StopText = _visible.Count > 0 ? _visible[0].StopText : "Gare centrale"
                };
                new AnnouncementBlocksWindow(this, _config, _modules, example, line, false).ShowDialog();
                Refresh(true);
            })));
            panel.Children.Add(Ui.Text("Info trafic de cette ligne (lue par le bloc « Info trafic », commune aux deux sens)", 11, true, Ui.Muted));
            panel.Children.Add(_traffic);

            panel.Children.Add(Section("3. Arrêts de ce sens"));
            panel.Children.Add(Ui.Text("Dans l'ordre du parcours. Double-cliquez sur un arrêt pour régler son nom prononcé ou en faire une exception.", 12, false, Ui.Muted));
            panel.Children.Add(_stops);
            panel.Children.Add(Ui.Toolbar(Ui.Button("Configurer l'arrêt sélectionné…", (s, e) => OpenStop())));

            _stops.MouseDoubleClick += (s, e) => { if (_stops.SelectedIndex >= 0) OpenStop(); };
            _direction.SelectionChanged += (s, e) => Refresh(false);
            _traffic.TextChanged += (s, e) =>
            {
                if (_loading || _line == null) return;
                var item = _modules.Traffic.FirstOrDefault(t => t.Line == _line);
                if (item == null)
                {
                    if (_traffic.Text.Length == 0) return;
                    item = new LineTraffic { Line = _line };
                    _modules.Traffic.Add(item);
                }
                item.Text = _traffic.Text;
                UpdateState();
            };
            _lines.SelectionChanged += (s, e) =>
            {
                _line = _lines.SelectedItem as string;
                _loading = true;
                _traffic.Text = _modules.Traffic.Where(t => t.Line == _line).Select(t => t.Text).FirstOrDefault() ?? string.Empty;
                _loading = false;
                Refresh(false);
            };
            _lines.ItemsSource = lines.Select(l => Json.Str(l, "name")).Where(n => n.Length > 0).Distinct().OrderBy(n => n).ToList();
            if (_lines.Items.Count > 0) _lines.SelectedIndex = 0;
            else Refresh(false);

            root.Children.Add(new ScrollViewer { Content = panel, VerticalScrollBarVisibility = ScrollBarVisibility.Auto, Padding = new Thickness(0, 0, 8, 0) });
            Content = root;
            Closing += (s, e) =>
            {
                if (DialogResult == true || Snapshot(_modules) == _saved) return;
                if (!Ui.Confirm("Des modifications ne sont pas enregistrées.\nFermer quand même et les abandonner ?")) e.Cancel = true;
            };
        }

        // Crée les réglages manquants pour chaque ligne / sens et chaque arrêt, sans toucher à ceux qui existent.
        private void SyncLines(List<object> lines)
        {
            foreach (var line in lines)
            {
                var name = Json.Str(line, "name");
                if (name.Length == 0) continue;
                foreach (var key in new[] { "outboundStops", "returnStops" })
                {
                    var direction = key == "outboundStops" ? "ALLER" : "RETOUR";
                    var points = LineData.ReadStops(line, key);
                    List<StopRow> route;
                    if (_routes.TryGetValue(RouteKey(name, direction), out route)) route.AddRange(points);
                    else _routes[RouteKey(name, direction)] = points;
                    if (!_modules.Lines.Any(l => l.Line == name && l.Direction == direction))
                    {
                        var last = points.LastOrDefault();
                        _modules.Lines.Add(new LineAnnouncements
                        {
                            Line = name, Direction = direction, LineText = name, Custom = false,
                            Destination = last == null ? string.Empty : last.Label ?? string.Empty,
                            Before = _modules.Before.Copy(), Arrival = _modules.Arrival.Copy(),
                            Intro = _modules.Intro.Copy(), Welcome = _modules.Welcome.Copy(), Terminus = _modules.Terminus.Copy()
                        });
                    }
                    foreach (var stop in points)
                    {
                        var old = _modules.Find(name, stop.City, stop.Label, stop.Lat, stop.Lng, direction);
                        if (old != null && old.Direction == direction) continue;
                        if (old != null)
                        {
                            // Réglage d'une version sans sens : repris tel quel pour ce sens.
                            var migrated = Copy(old);
                            migrated.Direction = direction;
                            _modules.Stops.Add(migrated);
                            continue;
                        }
                        _modules.Stops.Add(new StopAnnouncement
                        {
                            Line = name, Direction = direction, City = stop.City ?? string.Empty, Label = stop.Label ?? string.Empty, Lat = stop.Lat, Lng = stop.Lng,
                            StopText = stop.Label ?? string.Empty, LineText = name, DirectionText = string.Empty,
                            Before = _modules.Before.Copy(), Arrival = _modules.Arrival.Copy()
                        });
                    }
                }
            }
        }

        private LineAnnouncements CurrentLine()
        {
            var direction = _direction.SelectedItem as string;
            return _modules.Lines.FirstOrDefault(l => l.Line == _line && l.Direction == direction);
        }

        private void Refresh(bool keepSelection)
        {
            var direction = _direction.SelectedItem as string;
            var selected = keepSelection ? _stops.SelectedIndex : -1;
            _visible = new List<StopAnnouncement>();
            List<StopRow> route;
            if (_line != null && _routes.TryGetValue(RouteKey(_line, direction), out route))
            {
                foreach (var point in route)
                {
                    var item = _modules.Find(_line, point.City, point.Label, point.Lat, point.Lng, direction);
                    if (item != null && item.Direction == direction && !_visible.Contains(item)) _visible.Add(item);
                }
            }
            var line = CurrentLine();
            var inherited = line != null && line.Custom ? "suit la ligne / le sens" : "suit le modèle général";
            _stops.ItemsSource = _visible.Select((s, index) =>
                (index + 1) + ". " + (string.IsNullOrEmpty(s.City) ? string.Empty : s.City + " — ") + s.Label + "   [" + (s.Custom ? "exception personnalisée" : inherited) + "]").ToList();
            if (selected >= 0 && selected < _visible.Count) _stops.SelectedIndex = selected;
            UpdateState();
        }

        private void UpdateState()
        {
            var line = CurrentLine();
            if (line == null) _lineState.Text = "Aucune ligne disponible : créez d'abord une ligne dans « Lignes et itinéraires ».";
            else
            {
                _lineState.Text = (line.Custom ? "Ce sens a ses propres annonces." : "Ce sens suit le modèle général.")
                    + "  Numéro prononcé : « " + line.LineText + " »  ·  Destination : « " + line.Destination + " »"
                    + (_visible.Count == 0 ? "  ·  Aucun arrêt dans ce sens." : string.Empty);
            }
            _dirty.Text = Snapshot(_modules) == _saved ? string.Empty : "Modifications non enregistrées";
        }

        private void OpenStop()
        {
            if (_stops.SelectedIndex < 0) { Ui.Error("Sélectionnez un arrêt dans la liste."); return; }
            new AnnouncementBlocksWindow(this, _config, _modules, _visible[_stops.SelectedIndex], null, false).ShowDialog();
            Refresh(true);
        }
    }

    // Pavé de blocs : modèle général, annonces d'une ligne / d'un sens, ou exception d'un arrêt.
    internal sealed class AnnouncementBlocksWindow : Window
    {
        private static readonly string[] Kinds = { "TEXT", "STOP", "LINE", "DIRECTION", "TRAFFIC", "PAUSE", "EXISTING" };
        private static readonly string[] Labels = { "Champ libre", "Nom d'arrêt", "Numéro de ligne", "Destination", "Info trafic", "Pause", "Annonce existante" };
        private static readonly AnnouncementBlock LineBlock = new AnnouncementBlock { Kind = "LINE" };
        private static readonly AnnouncementBlock DirectionBlock = new AnnouncementBlock { Kind = "DIRECTION" };
        private static string _lastVoice;

        private readonly List<Func<bool>> _checks = new List<Func<bool>>();
        private readonly AnnouncementModules _modules;
        private readonly SaeivConfig _config;
        private readonly StopAnnouncement _draft;
        // Non nul pour le modèle général et pour une ligne / un sens ; nul pour un arrêt.
        private readonly LineAnnouncements _lineDraft;
        private readonly StackPanel _sequences = new StackPanel();
        private readonly ComboBox _testVoice = new ComboBox { MinWidth = 300 };
        private readonly MediaPlayer _player = new MediaPlayer();
        private readonly System.Windows.Threading.DispatcherTimer _pause = new System.Windows.Threading.DispatcherTimer();
        private readonly string _initial;
        private bool _previewing;
        private int _previewGeneration;
        private EventHandler _pauseHandler;
        private EventHandler _endedHandler;
        private EventHandler<ExceptionEventArgs> _failedHandler;

        private bool IsStop { get { return _lineDraft == null; } }
        private bool Editable { get { return IsStop ? _draft.Custom : _lineDraft.Custom; } }
        private AnnouncementSequence Before { get { return IsStop ? _draft.Before : _lineDraft.Before; } }
        private AnnouncementSequence Arrival { get { return IsStop ? _draft.Arrival : _lineDraft.Arrival; } }

        public AnnouncementBlocksWindow(Window owner, SaeivConfig config, AnnouncementModules modules, StopAnnouncement stop, LineAnnouncements line, bool general)
        {
            Owner = owner; _modules = modules; _config = config;
            _draft = AnnouncementModulesWindow.Copy(stop);
            if (line != null) _lineDraft = modules.ResolveLine(line);
            else if (general)
            {
                _lineDraft = new LineAnnouncements
                {
                    Custom = true, LineText = stop.LineText, Destination = stop.DirectionText,
                    Before = modules.Before.Copy(), Arrival = modules.Arrival.Copy(),
                    Intro = modules.Intro.Copy(), Welcome = modules.Welcome.Copy(), Terminus = modules.Terminus.Copy()
                };
            }
            else LoadInherited(stop.Custom);

            Title = general ? "Modèle général des annonces"
                : line != null ? line.Line + " — " + line.Direction + " — annonces de la ligne"
                : stop.Line + " (" + stop.Direction + ") — " + (string.IsNullOrEmpty(stop.City) ? string.Empty : stop.City + " — ") + stop.Label;
            Width = 1040; Height = Math.Min(800, SystemParameters.WorkArea.Height); MinWidth = 850; MinHeight = 540;
            Background = Brushes.White; WindowStartupLocation = WindowStartupLocation.CenterOwner;

            var root = new DockPanel { Margin = new Thickness(20) };
            var footer = Ui.Toolbar(Ui.Button("Valider", (s, e) =>
            {
                if (!Validate()) return;
                if (line != null)
                {
                    line.Custom = _lineDraft.Custom;
                    line.LineText = _lineDraft.LineText; line.Destination = _lineDraft.Destination;
                    line.Before = _lineDraft.Before; line.Arrival = _lineDraft.Arrival;
                    line.Intro = _lineDraft.Intro; line.Welcome = _lineDraft.Welcome; line.Terminus = _lineDraft.Terminus;
                }
                else if (general)
                {
                    modules.Before = _lineDraft.Before; modules.Arrival = _lineDraft.Arrival;
                    modules.Intro = _lineDraft.Intro; modules.Welcome = _lineDraft.Welcome; modules.Terminus = _lineDraft.Terminus;
                }
                else
                {
                    stop.StopText = _draft.StopText; stop.Custom = _draft.Custom;
                    stop.Before = _draft.Before; stop.Arrival = _draft.Arrival;
                }
                DialogResult = true;
            }, true), Ui.Button("Annuler", (s, e) => Close()), Ui.Button("Arrêter l'écoute", (s, e) => StopPreview()));
            footer.Margin = new Thickness(0, 10, 0, 0);
            DockPanel.SetDock(footer, Dock.Bottom); root.Children.Add(footer);

            var body = new StackPanel();
            body.Children.Add(Ui.Title(Title));
            body.Children.Add(Ui.Text("Valider reporte ces réglages dans la fenêtre des annonces ; ils ne sont enregistrés qu'avec son bouton « Enregistrer ».", 12, false, Ui.Muted));

            var voiceLabel = Ui.Text("Voix de test sur ce PC (ne modifie pas la voix de l'UC)", 11, true, Ui.Muted);
            voiceLabel.Margin = new Thickness(0, 10, 0, 3);
            body.Children.Add(voiceLabel);
            Action refreshVoices = () =>
            {
                StopPreview();
                var wanted = (_testVoice.SelectedItem as string) ?? _lastVoice;
                var voices = TtsEngine.InstalledVoices();
                if (TtsEngine.FindInfovoxVoice() == TtsEngine.Sapi4Voice) voices.Insert(0, TtsEngine.Sapi4Voice);
                _testVoice.ItemsSource = voices;
                _testVoice.SelectedIndex = wanted != null && voices.Contains(wanted) ? voices.IndexOf(wanted) : (voices.Count > 0 ? 0 : -1);
                if (voices.Count == 0) Ui.Error("Aucune voix compatible détectée sur ce PC. Installez une voix compatible avec T-REX 32 bits, puis actualisez.");
            };
            _testVoice.SelectionChanged += (s, e) =>
            {
                StopPreview();
                var voice = _testVoice.SelectedItem as string;
                if (voice != null) _lastVoice = voice;
            };
            body.Children.Add(Ui.Toolbar(_testVoice, Ui.Button("Actualiser les voix du PC", (s, e) => refreshVoices())));
            Loaded += (s, e) => refreshVoices();
            body.Children.Add(Ui.Text("Les textes consécutifs avec les mêmes réglages sont lus d'un trait ; ajoutez un bloc Pause pour un silence. Vitesse : 50 à 150 %. Tonalité : -10 (grave) à +10 (aigu). Rayon 0 avant l'arrêt = annonce immédiate. « À l'arrêt » se déclenche à l'entrée dans le rayon GPS, pas à l'ouverture des portes.", 12, false, Ui.Muted));

            if (general)
            {
                var note = Ui.Text("Ce modèle s'applique à toutes les lignes / sens non personnalisés. « 402 », « Centre-ville » et « Gare centrale » ne servent que d'exemples pour l'écoute.", 12);
                note.Margin = new Thickness(0, 10, 0, 0);
                body.Children.Add(note);
            }
            else if (line != null)
            {
                AddText(body, "Numéro de ligne prononcé (commun à tous les arrêts de ce sens)", _lineDraft.LineText, t => { _lineDraft.LineText = t; Draw(); });
                AddText(body, "Destination prononcée (commune à tous les arrêts de ce sens)", _lineDraft.Destination, t => { _lineDraft.Destination = t; Draw(); });
                var customLine = new CheckBox { Content = "Personnaliser les annonces de cette ligne / ce sens (sinon suivre le modèle général)", IsChecked = _lineDraft.Custom, Margin = new Thickness(0, 4, 0, 4) };
                customLine.Click += (s, e) =>
                {
                    StopPreview();
                    _lineDraft.Custom = customLine.IsChecked == true;
                    if (!_lineDraft.Custom)
                    {
                        _lineDraft.Before = modules.Before.Copy(); _lineDraft.Arrival = modules.Arrival.Copy();
                        _lineDraft.Intro = modules.Intro.Copy(); _lineDraft.Welcome = modules.Welcome.Copy(); _lineDraft.Terminus = modules.Terminus.Copy();
                    }
                    Draw();
                };
                body.Children.Add(customLine);
            }
            else
            {
                AddText(body, "Nom d'arrêt prononcé", _draft.StopText, t => { _draft.StopText = t; Draw(); });
                body.Children.Add(Ui.Text("Numéro de ligne « " + Resolve(LineBlock) + " » et destination « " + Resolve(DirectionBlock) + " » : définis dans les annonces de la ligne / du sens, comme l'annonce de ligne, l'accueil voyageurs et le terminus.", 12, false, Ui.Muted));
                var custom = new CheckBox { Content = "Faire une exception pour cet arrêt (sinon suivre sa ligne / son sens)", IsChecked = _draft.Custom, Margin = new Thickness(0, 8, 0, 4) };
                custom.Click += (s, e) =>
                {
                    StopPreview();
                    _draft.Custom = custom.IsChecked == true;
                    if (!_draft.Custom) LoadInherited(false);
                    Draw();
                };
                body.Children.Add(custom);
                var copies = modules.Stops.Where(s => s != stop && s.Label == stop.Label && s.City == stop.City && !string.IsNullOrEmpty(s.Direction)).ToList();
                if (copies.Count > 0)
                {
                    var source = new ComboBox { ItemsSource = copies.Select(s => s.Line + " (" + s.Direction + ") — " + s.Label).ToList(), MinWidth = 260, SelectedIndex = 0 };
                    body.Children.Add(Ui.Toolbar(source, Ui.Button("Copier les blocs de cet arrêt du même nom", (s, e) =>
                    {
                        StopPreview();
                        var other = copies[source.SelectedIndex];
                        _draft.Before = modules.Sequence(other, false).Copy(); _draft.Arrival = modules.Sequence(other, true).Copy();
                        _draft.Custom = true; custom.IsChecked = true;
                        Draw();
                    })));
                }
            }

            body.Children.Add(_sequences);
            Draw();
            root.Children.Add(new ScrollViewer { Content = body, VerticalScrollBarVisibility = ScrollBarVisibility.Auto, Padding = new Thickness(0, 0, 8, 0) });
            Content = root;
            _initial = State();
            Closing += (s, e) =>
            {
                if (DialogResult == true || State() == _initial) return;
                if (!Ui.Confirm("Fermer sans valider les modifications de cette fenêtre ?")) e.Cancel = true;
            };
            Closed += (s, e) => { StopPreview(); _player.Close(); };
        }

        private string State()
        {
            return AnnouncementModulesWindow.Snapshot(_draft) + (_lineDraft == null ? string.Empty : AnnouncementModulesWindow.Snapshot(_lineDraft));
        }

        // Blocs d'un arrêt : les siens s'il fait exception, sinon ceux hérités de sa ligne ou du modèle général.
        private void LoadInherited(bool custom)
        {
            var probe = AnnouncementModulesWindow.Copy(_draft);
            probe.Custom = custom;
            _draft.Before = _modules.Sequence(probe, false).Copy();
            _draft.Arrival = _modules.Sequence(probe, true).Copy();
        }

        // Valeur lue par un bloc, avec les saisies en cours de cette fenêtre.
        private string Resolve(AnnouncementBlock block)
        {
            if (_lineDraft != null && block.Kind == "LINE") return _lineDraft.LineText;
            if (_lineDraft != null && block.Kind == "DIRECTION") return _lineDraft.Destination;
            return _modules.Text(block, _draft);
        }

        private static void AddText(Panel panel, string label, string value, Action<string> change)
        {
            var title = Ui.Text(label, 11, true, Ui.Muted);
            title.Margin = new Thickness(0, 8, 0, 0);
            panel.Children.Add(title);
            var box = new TextBox { Text = value ?? string.Empty, MaxLength = 500, Margin = new Thickness(0, 3, 0, 4) };
            box.TextChanged += (s, e) => change(box.Text);
            panel.Children.Add(box);
        }

        private static TextBlock Label(string text, bool bold = false)
        {
            var label = Ui.Text(text, 12, bold);
            label.VerticalAlignment = VerticalAlignment.Center;
            label.TextWrapping = TextWrapping.NoWrap;
            label.Margin = new Thickness(6, 0, 4, 0);
            return label;
        }

        private static Button Small(string text, RoutedEventHandler click, bool enabled = true)
        {
            var button = Ui.Button(text, click);
            button.MinWidth = 34; button.Margin = new Thickness(2); button.IsEnabled = enabled;
            return button;
        }

        private TextBox Number(string label, int value, int min, int max, Action<int> change)
        {
            var box = new TextBox { Text = value.ToString(), Width = 58, Margin = new Thickness(2, 3, 6, 3), VerticalAlignment = VerticalAlignment.Center, ToolTip = label + " (" + min + " à " + max + ")" };
            Func<bool> check = () =>
            {
                int number;
                var valid = int.TryParse(box.Text, out number) && number >= min && number <= max;
                box.Background = valid ? Brushes.White : Brushes.MistyRose;
                if (valid) change(number);
                return valid;
            };
            box.TextChanged += (s, e) => check();
            _checks.Add(check);
            return box;
        }

        private IEnumerable<AnnouncementSequence> Sequences()
        {
            yield return Before; yield return Arrival;
            if (_lineDraft != null) { yield return _lineDraft.Intro; yield return _lineDraft.Welcome; yield return _lineDraft.Terminus; }
        }

        private bool Validate()
        {
            if (_checks.Select(c => c()).ToList().Any(ok => !ok)) { Ui.Error("Corrigez les valeurs numériques en rouge."); return false; }
            foreach (var sequence in Sequences())
                if (sequence.Blocks.Any(b => b.Kind == "EXISTING" && !_config.Announcements.Any(a => a.Id == b.AnnouncementId)))
                { Ui.Error("Choisissez une annonce pour chaque bloc « Annonce existante »."); return false; }
            return true;
        }

        private void Draw()
        {
            _checks.Clear(); _sequences.Children.Clear();
            if (!Editable)
            {
                var hint = Ui.Text(IsStop
                    ? "Cet arrêt suit les annonces de sa ligne / son sens, affichées ci-dessous. Cochez « Faire une exception » pour les modifier."
                    : "Ce sens suit le modèle général, affiché ci-dessous. Cochez « Personnaliser » pour le modifier.", 12, true, Ui.Carbon);
                hint.Margin = new Thickness(0, 8, 0, 0);
                _sequences.Children.Add(hint);
            }
            AddSequence("Avant l'arrêt", Before, true);
            AddSequence("À l'arrêt", Arrival, true);
            if (_lineDraft != null)
            {
                AddSequence("Annonce de ligne au début de la course", _lineDraft.Intro, false);
                AddSequence("Accueil voyageurs (juste après l'annonce « À l'arrêt », même rayon GPS)", _lineDraft.Welcome, false);
                AddSequence("Terminus (au dernier arrêt)", _lineDraft.Terminus, false);
            }
        }

        private void AddSequence(string title, AnnouncementSequence sequence, bool radius)
        {
            var editable = Editable;
            var panel = new StackPanel { Margin = new Thickness(10) };
            var enabled = new CheckBox { Content = title, IsChecked = sequence.Enabled, FontWeight = FontWeights.Bold, IsEnabled = editable, VerticalAlignment = VerticalAlignment.Center, Margin = new Thickness(0, 0, 12, 0) };
            enabled.Click += (s, e) => sequence.Enabled = enabled.IsChecked == true;
            // L'écoute reste possible pour un module hérité ; seule sa modification est verrouillée.
            panel.Children.Add(Ui.Toolbar(enabled, Ui.Button("Écouter", (s, e) => Preview(sequence))));
            var content = new StackPanel { IsEnabled = editable, Opacity = editable ? 1 : 0.6 };
            if (radius) content.Children.Add(Ui.Toolbar(Label("Rayon GPS de déclenchement (m)"), Number("Rayon GPS", sequence.DistanceMeters, 0, 2000, n => sequence.DistanceMeters = n)));
            if (sequence.Blocks.Count == 0) content.Children.Add(Ui.Text("Aucun bloc : rien ne sera lu.", 12, false, Ui.Muted));
            for (var index = 0; index < sequence.Blocks.Count; index++)
            {
                var position = index; var block = sequence.Blocks[index];
                var row = new WrapPanel { Margin = new Thickness(0, 3, 0, 3), Background = Ui.Panel };
                var kindIndex = Array.IndexOf(Kinds, block.Kind);
                var name = Label((index + 1) + ". " + (kindIndex < 0 ? block.Kind : Labels[kindIndex]), true);
                name.MinWidth = 150;
                row.Children.Add(name);
                var spoken = true;
                if (block.Kind == "TEXT")
                {
                    var text = new TextBox { Text = block.Text, Width = 300, MaxLength = 500, Margin = new Thickness(2, 3, 6, 3), VerticalAlignment = VerticalAlignment.Center };
                    text.TextChanged += (s, e) => block.Text = text.Text;
                    row.Children.Add(text);
                }
                else if (block.Kind == "EXISTING")
                {
                    var existing = new ComboBox { Width = 300, Margin = new Thickness(2, 3, 6, 3), VerticalAlignment = VerticalAlignment.Center, ItemsSource = _config.Announcements.Select(a => a.Name).ToList(), SelectedIndex = _config.Announcements.FindIndex(a => a.Id == block.AnnouncementId) };
                    existing.SelectionChanged += (s, e) =>
                    {
                        if (existing.SelectedIndex < 0) return;
                        block.AnnouncementId = _config.Announcements[existing.SelectedIndex].Id;
                        Dispatcher.BeginInvoke(new Action(Draw));
                    };
                    row.Children.Add(existing);
                    var announcement = _config.Announcements.FirstOrDefault(a => a.Id == block.AnnouncementId);
                    spoken = announcement == null || string.IsNullOrEmpty(announcement.SoundFile);
                }
                else if (block.Kind == "PAUSE")
                {
                    row.Children.Add(Label("durée (ms)"));
                    row.Children.Add(Number("Pause en millisecondes", block.PauseMs, 0, 10000, n => block.PauseMs = n));
                    spoken = false;
                }
                else
                {
                    var value = Resolve(block);
                    var empty = string.IsNullOrWhiteSpace(value);
                    var shown = Label(empty ? "(vide : rien ne sera lu)" : "« " + value + " »");
                    shown.Width = 300; shown.TextTrimming = TextTrimming.CharacterEllipsis; shown.ToolTip = empty ? null : value;
                    shown.Foreground = empty ? Ui.Red : Ui.Muted;
                    row.Children.Add(shown);
                }
                if (block.Kind == "EXISTING" && !spoken) row.Children.Add(Label("fichier audio : vitesse et tonalité sans effet"));
                else if (spoken)
                {
                    row.Children.Add(Label("Vitesse %")); row.Children.Add(Number("Vitesse %", block.Rate, 50, 150, n => block.Rate = n));
                    row.Children.Add(Label("Tonalité")); row.Children.Add(Number("Tonalité : grave (-) / aigu (+)", block.Pitch, -10, 10, n => block.Pitch = n));
                }
                row.Children.Add(Small("↑", (s, e) => { if (!Validate()) return; sequence.Blocks.RemoveAt(position); sequence.Blocks.Insert(position - 1, block); Draw(); }, position > 0));
                row.Children.Add(Small("↓", (s, e) => { if (!Validate()) return; sequence.Blocks.RemoveAt(position); sequence.Blocks.Insert(position + 1, block); Draw(); }, position < sequence.Blocks.Count - 1));
                row.Children.Add(Small("Retirer", (s, e) => { sequence.Blocks.Remove(block); Draw(); }));
                content.Children.Add(row);
            }
            var kind = new ComboBox { ItemsSource = Labels, SelectedIndex = 0, Width = 180, Margin = new Thickness(0, 0, 6, 0) };
            var add = Ui.Toolbar(kind, Ui.Button("Ajouter un bloc", (s, e) =>
            {
                if (!Validate()) return;
                if (sequence.Blocks.Count >= 40) { Ui.Error("Maximum 40 blocs par module."); return; }
                if (Kinds[kind.SelectedIndex] == "EXISTING" && _config.Announcements.Count == 0)
                { Ui.Error("La bibliothèque des annonces existantes est vide : ajoutez-y d'abord une annonce depuis le configurateur."); return; }
                sequence.Blocks.Add(new AnnouncementBlock { Kind = Kinds[kind.SelectedIndex] });
                Draw();
            }));
            add.Margin = new Thickness(0, 6, 0, 0);
            content.Children.Add(add);
            panel.Children.Add(content);
            _sequences.Children.Add(new Border { BorderBrush = Ui.Line, BorderThickness = new Thickness(1), Margin = new Thickness(0, 12, 0, 0), Child = panel });
        }

        private void StopPreview()
        {
            _previewGeneration++; _previewing = false; _pause.Stop(); _player.Stop(); TtsEngine.Cancel();
            if (_pauseHandler != null) _pause.Tick -= _pauseHandler;
            if (_endedHandler != null) _player.MediaEnded -= _endedHandler;
            if (_failedHandler != null) _player.MediaFailed -= _failedHandler;
            _pauseHandler = null; _endedHandler = null; _failedHandler = null;
        }

        private void Preview(AnnouncementSequence sequence)
        {
            if (!Validate()) return;
            var selectedVoice = _testVoice.SelectedItem as string;
            if (selectedVoice == null && sequence.Blocks.Any(b => b.Kind != "PAUSE" && b.Kind != "EXISTING"))
            { Ui.Error("Choisissez une voix de test installée sur ce PC."); return; }
            StopPreview(); _previewing = true;
            var generation = _previewGeneration;
            var blocks = sequence.PlaybackBlocks(Resolve);
            Action<int> play = null;
            Action<string> failed = error => { StopPreview(); Ui.Error(error); };
            play = index =>
            {
                if (!_previewing || generation != _previewGeneration) return;
                if (index >= blocks.Count) { _previewing = false; return; }
                var block = blocks[index];
                if (block.Kind == "PAUSE")
                {
                    EventHandler tick = null;
                    tick = (s, e) => { _pause.Stop(); _pause.Tick -= tick; play(index + 1); };
                    _pauseHandler = tick;
                    _pause.Tick += tick; _pause.Interval = TimeSpan.FromMilliseconds(Math.Max(1, block.PauseMs)); _pause.Start(); return;
                }
                var text = Resolve(block);
                if (block.Kind == "EXISTING")
                {
                    var announcement = _config.Announcements.FirstOrDefault(a => a.Id == block.AnnouncementId);
                    if (announcement == null) { failed("Choisissez une annonce existante."); return; }
                    if (!string.IsNullOrEmpty(announcement.SoundFile))
                    {
                        var path = SaeivStore.ResolvePath(SaeivStore.SoundsFolder, announcement.SoundFile);
                        if (path == null || !File.Exists(path)) { failed("Fichier audio introuvable."); return; }
                        EventHandler ended = null;
                        EventHandler<ExceptionEventArgs> error = null;
                        ended = (s, e) => { _player.MediaEnded -= ended; _player.MediaFailed -= error; play(index + 1); };
                        error = (s, e) => { _player.MediaEnded -= ended; _player.MediaFailed -= error; failed("Lecture audio impossible : " + e.ErrorException.Message); };
                        _endedHandler = ended; _failedHandler = error;
                        _player.MediaEnded += ended; _player.MediaFailed += error;
                        try { _player.Open(new Uri(path)); _player.Play(); }
                        catch (Exception exception) { failed("Lecture audio impossible : " + exception.Message); }
                        return;
                    }
                    text = TtsEngine.Fill(announcement.Text, Resolve(LineBlock), Resolve(DirectionBlock), _draft.StopText, string.Empty, _draft.City);
                }
                if (string.IsNullOrWhiteSpace(text)) { play(index + 1); return; }
                if (selectedVoice == null) { failed("Choisissez une voix de test installée sur ce PC."); return; }
                var norm = AnnouncementModulesWindow.Copy(_config.Norms.Tts);
                norm.UseSelectedVoice = true;
                norm.Voice = selectedVoice;
                norm.Engine = selectedVoice == TtsEngine.Sapi4Voice ? "SAPI4" : "SAPI5";
                norm.Rate = block.Rate; norm.Pitch = block.Pitch;
                // Processus séparé : une voix installée mais défaillante ne doit pas pouvoir faire planter T-REX.
                TtsEngine.SpeakIsolated(text, norm, error => Dispatcher.BeginInvoke(new Action(() =>
                {
                    if (generation != _previewGeneration) return;
                    if (error != null) failed("La voix de test « " + selectedVoice + " » n'a pas pu lire le texte :\n" + error + "\n\nChoisissez une autre voix de test dans la liste.");
                    else play(index + 1);
                })));
            };
            play(0);
        }
    }
}
