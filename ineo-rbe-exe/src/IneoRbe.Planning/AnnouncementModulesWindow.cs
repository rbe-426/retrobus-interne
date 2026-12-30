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
    public sealed class AnnouncementModulesWindow : Window
    {
        private readonly AnnouncementModules _modules;
        private readonly SaeivConfig _config;
        private readonly ListBox _stops = new ListBox { MinHeight = 250 };
        private readonly ComboBox _lines = new ComboBox { MinWidth = 200 };
        private readonly ComboBox _direction = new ComboBox { ItemsSource = new[] { "ALLER", "RETOUR" }, SelectedIndex = 0, MinWidth = 160 };
        private readonly TextBox _traffic = new TextBox { MaxLength = 800, AcceptsReturn = true, Height = 70, TextWrapping = TextWrapping.Wrap };
        private List<StopAnnouncement> _visible = new List<StopAnnouncement>();
        private string _line;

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

        public static object ToJson(AnnouncementModules value)
        {
            using (var stream = new MemoryStream())
            {
                new DataContractJsonSerializer(typeof(AnnouncementModules)).WriteObject(stream, value);
                return Json.Parse(Encoding.UTF8.GetString(stream.ToArray()));
            }
        }

        public AnnouncementModulesWindow(Window owner, SaeivConfig config, List<object> lines, Func<bool> save)
        {
            Owner = owner; Title = "Annonces sonores par blocs — " + Ui.AppName;
            Width = 920; Height = 740; MinWidth = 680; MinHeight = 520;
            Background = Brushes.White; WindowStartupLocation = WindowStartupLocation.CenterOwner;
            _config = config;
            _modules = Copy(config.AnnouncementModules);
            var root = new DockPanel { Margin = new Thickness(20) };
            var bottom = Ui.Toolbar(Ui.Button("Enregistrer", (s, e) =>
            {
                var old = config.AnnouncementModules;
                config.AnnouncementModules = _modules;
                if (save()) DialogResult = true;
                else config.AnnouncementModules = old;
            }, true), Ui.Button("Annuler", (s, e) => Close()));
            DockPanel.SetDock(bottom, Dock.Bottom); root.Children.Add(bottom);
            var panel = new StackPanel();
            panel.Children.Add(Ui.Title("Assemblage des annonces sonores"));
            panel.Children.Add(Ui.Text("Choisissez une ligne et un sens, puis composez ses annonces. Les arrêts héritent de ces blocs ; seules les exceptions nécessitent une personnalisation. Sans bloc pause, les lectures s'enchaînent.", 12, false, Ui.Muted));
            var enabled = new CheckBox { Content = "Activer les modules pour ce profil véhicule", IsChecked = _modules.Enabled, Margin = new Thickness(0, 12, 0, 12) };
            enabled.Click += (s, e) => _modules.Enabled = enabled.IsChecked == true;
            panel.Children.Add(enabled);
            panel.Children.Add(Ui.Toolbar(Ui.Button("Configurer le modèle général…", (s, e) =>
            {
                var example = new StopAnnouncement { StopText = "Gare centrale", LineText = "402", DirectionText = "Centre-ville", Line = _line };
                Edit(example, true);
            }), Ui.Button("Configurer l'arrêt sélectionné…", (s, e) => OpenStop(), true)));
            panel.Children.Add(Ui.Button("Configurer les annonces de la ligne et du sens…", (s, e) =>
            {
                var line = _modules.Lines.FirstOrDefault(l => l.Line == _line && l.Direction == (string)_direction.SelectedItem);
                if (line == null) { Ui.Error("Sélectionnez une ligne et un sens."); return; }
                var example = new StopAnnouncement { Line = line.Line, Direction = line.Direction, StopText = "Gare", LineText = line.LineText, DirectionText = line.Destination };
                new AnnouncementBlocksWindow(this, _config, _modules, example, true, line).ShowDialog();
                Refresh();
            }, true));
            panel.Children.Add(Ui.Text("Ligne"));
            panel.Children.Add(_lines);
            panel.Children.Add(Ui.Text("Sens"));
            panel.Children.Add(_direction);
            _direction.SelectionChanged += (s, e) => Refresh();
            panel.Children.Add(Ui.Text("Info trafic de cette ligne (bloc « Info trafic »)", 12, true));
            panel.Children.Add(_traffic);
            panel.Children.Add(Ui.Text("Arrêts — double-cliquer pour ouvrir le pavé de blocs", 12, true));
            panel.Children.Add(_stops);
            _stops.MouseDoubleClick += (s, e) => OpenStop();
            _traffic.TextChanged += (s, e) =>
            {
                if (_line == null) return;
                var item = _modules.Traffic.FirstOrDefault(t => t.Line == _line);
                if (item == null) { item = new LineTraffic { Line = _line }; _modules.Traffic.Add(item); }
                item.Text = _traffic.Text;
            };
            _lines.SelectionChanged += (s, e) =>
            {
                _line = _lines.SelectedItem as string;
                _traffic.Text = _modules.Traffic.Where(t => t.Line == _line).Select(t => t.Text).FirstOrDefault() ?? "";
                Refresh();
            };
            foreach (var line in lines)
            {
                var name = Json.Str(line, "name");
                foreach (var key in new[] { "outboundStops", "returnStops" })
                {
                var direction = key == "outboundStops" ? "ALLER" : "RETOUR";
                var points = LineData.ReadStops(line, key);
                if (!_modules.Lines.Any(l => l.Line == name && l.Direction == direction))
                {
                    var last = points.LastOrDefault();
                    _modules.Lines.Add(new LineAnnouncements {
                        Line = name, Direction = direction, LineText = name, Custom = false,
                        Destination = last == null ? "" : last.Label,
                        Before = _modules.Before.Copy(), Arrival = _modules.Arrival.Copy(),
                        Intro = new AnnouncementSequence(), Welcome = new AnnouncementSequence(), Terminus = new AnnouncementSequence()
                    });
                }
                foreach (var stop in LineData.ReadStops(line, key))
                {
                    var old = _modules.Find(name, stop.City, stop.Label, stop.Lat, stop.Lng, direction);
                    if (old != null && old.Direction == direction) continue;
                    if (old != null)
                    {
                        var migrated = Copy(old); migrated.Direction = direction;
                        _modules.Stops.Add(migrated); continue;
                    }
                    _modules.Stops.Add(new StopAnnouncement {
                        Line = name, Direction = direction, City = stop.City ?? "", Label = stop.Label ?? "", Lat = stop.Lat, Lng = stop.Lng,
                        StopText = stop.Label ?? "", LineText = name, DirectionText = "",
                        Before = _modules.Before.Copy(), Arrival = _modules.Arrival.Copy()
                    });
                }
                }
            }
            _lines.ItemsSource = lines.Select(l => Json.Str(l, "name")).Distinct().OrderBy(n => n).ToList();
            if (_lines.Items.Count > 0) _lines.SelectedIndex = 0;
            root.Children.Add(new ScrollViewer { Content = panel, VerticalScrollBarVisibility = ScrollBarVisibility.Auto });
            Content = root;
        }

        private void Refresh()
        {
            _visible = _modules.Stops.Where(s => s.Line == _line && s.Direction == (string)_direction.SelectedItem).ToList();
            _stops.ItemsSource = _visible.Select(s => s.City + " — " + s.Label + (s.Custom ? "  [personnalisé]" : "  [modèle ligne / sens]")).ToList();
        }

        private void OpenStop()
        {
            if (_stops.SelectedIndex < 0) { Ui.Error("Sélectionnez un arrêt."); return; }
            Edit(_visible[_stops.SelectedIndex], false);
            Refresh();
        }

        private void Edit(StopAnnouncement stop, bool template)
        {
            var editor = new AnnouncementBlocksWindow(this, _config, _modules, stop, template);
            editor.ShowDialog();
        }
    }

    internal sealed class AnnouncementBlocksWindow : Window
    {
        private readonly List<Func<bool>> _checks = new List<Func<bool>>();
        private readonly StopAnnouncement _draft;
        private readonly AnnouncementModules _modules;
        private readonly SaeivConfig _config;
        private readonly StackPanel _sequences = new StackPanel();
        private readonly bool _template;
        private readonly LineAnnouncements _lineDraft;
        private readonly ComboBox _testVoice = new ComboBox { MinWidth = 300 };
        private bool _previewing;
        private readonly MediaPlayer _player = new MediaPlayer();
        private readonly System.Windows.Threading.DispatcherTimer _pause = new System.Windows.Threading.DispatcherTimer();
        private int _previewGeneration;
        private EventHandler _pauseHandler;
        private EventHandler _endedHandler;
        private EventHandler<ExceptionEventArgs> _failedHandler;

        public AnnouncementBlocksWindow(Window owner, SaeivConfig config, AnnouncementModules modules, StopAnnouncement stop, bool template, LineAnnouncements line = null)
        {
            Owner = owner; _modules = modules; _config = config; _template = template;
            _draft = AnnouncementModulesWindow.Copy(stop);
            _lineDraft = line != null ? modules.ResolveLine(line) : template ? new LineAnnouncements {
                Custom = true, LineText = stop.LineText, Destination = stop.DirectionText,
                Before = modules.Before.Copy(), Arrival = modules.Arrival.Copy(),
                Intro = modules.Intro.Copy(), Welcome = modules.Welcome.Copy(), Terminus = modules.Terminus.Copy()
            } : null;
            _draft.Before = (template ? modules.Before : modules.Sequence(stop, false)).Copy();
            _draft.Arrival = (template ? modules.Arrival : modules.Sequence(stop, true)).Copy();
            if (_lineDraft != null) { _draft.Before = _lineDraft.Before; _draft.Arrival = _lineDraft.Arrival; }
            Title = template ? "Modèle commun des annonces" : stop.Line + " — " + stop.City + " — " + stop.Label;
            if (line != null) Title = line.Line + " — " + line.Direction + " — Annonces";
            Width = 1040; Height = 800; MinWidth = 850; MinHeight = 540;
            Background = Brushes.White; WindowStartupLocation = WindowStartupLocation.CenterOwner;
            var root = new DockPanel { Margin = new Thickness(20) };
            var footer = Ui.Toolbar(Ui.Button("Valider", (s, e) =>
            {
                if (!Validate()) return;
                if (line != null)
                {
                    line.Custom = _lineDraft.Custom;
                    line.LineText = _lineDraft.LineText; line.Destination = _lineDraft.Destination;
                    line.Before = _draft.Before; line.Arrival = _draft.Arrival;
                    line.Intro = _lineDraft.Intro; line.Welcome = _lineDraft.Welcome; line.Terminus = _lineDraft.Terminus;
                }
                else if (template)
                {
                    modules.Before = _draft.Before; modules.Arrival = _draft.Arrival;
                    modules.Intro = _lineDraft.Intro; modules.Welcome = _lineDraft.Welcome; modules.Terminus = _lineDraft.Terminus;
                }
                else
                {
                    stop.StopText = _draft.StopText; stop.LineText = _draft.LineText; stop.DirectionText = _draft.DirectionText;
                    stop.Custom = _draft.Custom; stop.Before = _draft.Before; stop.Arrival = _draft.Arrival;
                }
                DialogResult = true;
            }, true), Ui.Button("Annuler", (s, e) => Close()), Ui.Button("Arrêter l'écoute", (s, e) => StopPreview()));
            DockPanel.SetDock(footer, Dock.Bottom); root.Children.Add(footer);
            var body = new StackPanel();
            body.Children.Add(Ui.Title(Title));
            body.Children.Add(Ui.Text("Voix de test sur ce PC (ne modifie pas la voix de l'UC)", 12, true));
            Action refreshVoices = () =>
            {
                StopPreview();
                var selected = _testVoice.SelectedItem as string;
                var voices = TtsEngine.InstalledVoices();
                if (TtsEngine.FindInfovoxVoice() == TtsEngine.Sapi4Voice) voices.Insert(0, TtsEngine.Sapi4Voice);
                _testVoice.ItemsSource = voices;
                _testVoice.SelectedIndex = selected != null && voices.Contains(selected) ? voices.IndexOf(selected) : (voices.Count > 0 ? 0 : -1);
                if (voices.Count == 0) Ui.Error("Aucune voix compatible détectée sur ce PC. Installez une voix compatible avec T-REX 32 bits, puis actualisez.");
            };
            _testVoice.SelectionChanged += (s, e) => StopPreview();
            body.Children.Add(Ui.Toolbar(_testVoice, Ui.Button("Actualiser les voix du PC", (s, e) => refreshVoices())));
            Loaded += (s, e) => refreshVoices();
            body.Children.Add(Ui.Text("Les textes consécutifs avec les mêmes réglages sont lus d'un trait. Ajoutez un bloc Pause pour un silence. La ponctuation conserve son effet naturel. Vitesse : 50–150 %. Pitch : -10 à +10. Avant : rayon 0 = immédiatement. À l'arrêt = rayon GPS, pas ouverture des portes. Les fichiers audio ne sont pas modifiés.", 12, false, Ui.Muted));
            if (line != null)
            {
                AddText(body, "Numéro de ligne prononcé (commun aux arrêts de ce sens)", _lineDraft.LineText, t => { _lineDraft.LineText = t; _draft.LineText = t; });
                AddText(body, "Destination prononcée (commune aux arrêts de ce sens)", _lineDraft.Destination, t => { _lineDraft.Destination = t; _draft.DirectionText = t; });
                var customLine = new CheckBox { Content = "Personnaliser les annonces de cette ligne / ce sens (sinon suivre le modèle général)", IsChecked = _lineDraft.Custom, Margin = new Thickness(0, 8, 0, 8) };
                customLine.Click += (s, e) =>
                {
                    _lineDraft.Custom = customLine.IsChecked == true;
                    if (!_lineDraft.Custom)
                    {
                        _draft.Before = modules.Before.Copy(); _draft.Arrival = modules.Arrival.Copy();
                        _lineDraft.Intro = modules.Intro.Copy(); _lineDraft.Welcome = modules.Welcome.Copy(); _lineDraft.Terminus = modules.Terminus.Copy();
                    }
                    StopPreview(); Draw();
                };
                body.Children.Add(customLine);
            }
            if (!template)
            {
                AddText(body, "Nom d'arrêt prononcé (saisie manuelle)", _draft.StopText, t => _draft.StopText = t);
                AddText(body, "Numéro de ligne prononcé", _draft.LineText, t => _draft.LineText = t);
                AddText(body, "Direction prononcée (saisie manuelle)", _draft.DirectionText, t => _draft.DirectionText = t);
                var custom = new CheckBox { Content = "Personnaliser les blocs pour cet arrêt (sinon suivre le modèle ligne / sens)", IsChecked = stop.Custom, Margin = new Thickness(0, 8, 0, 8) };
                custom.Click += (s, e) => { _draft.Custom = custom.IsChecked == true; Draw(); };
                body.Children.Add(custom);
                var copies = modules.Stops.Where(s => s != stop && s.Label == stop.Label && s.City == stop.City).ToList();
                var source = new ComboBox { ItemsSource = copies.Select(s => s.Line + " — " + s.Label).ToList(), MinWidth = 180, SelectedIndex = copies.Count > 0 ? 0 : -1 };
                body.Children.Add(Ui.Toolbar(source, Ui.Button("Copier les blocs de cet arrêt similaire", (s, e) =>
                {
                    if (source.SelectedIndex < 0) { Ui.Error("Aucun arrêt similaire disponible."); return; }
                    var other = copies[source.SelectedIndex];
                    _draft.Before = modules.Sequence(other, false).Copy(); _draft.Arrival = modules.Sequence(other, true).Copy();
                    _draft.Custom = true; custom.IsChecked = true; Draw();
                })));
            }
            body.Children.Add(_sequences); Draw();
            root.Children.Add(new ScrollViewer { Content = body, VerticalScrollBarVisibility = ScrollBarVisibility.Auto });
            Content = root;
            Closed += (s, e) => { StopPreview(); _player.Close(); };
        }

        private static void AddText(Panel panel, string label, string value, Action<string> change)
        {
            panel.Children.Add(Ui.Text(label, 11, true, Ui.Muted));
            var box = new TextBox { Text = value ?? "", MaxLength = 500, Margin = new Thickness(0, 3, 0, 8) };
            box.TextChanged += (s, e) => change(box.Text);
            panel.Children.Add(box);
        }

        private TextBox Number(string label, int value, int min, int max, Action<int> change)
        {
            var box = new TextBox { Text = value.ToString(), Width = 64, Margin = new Thickness(4), ToolTip = label + " (" + min + " à " + max + ")" };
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
            AddSequence("Avant l'arrêt", _draft.Before);
            AddSequence("À l'arrêt", _draft.Arrival);
            if (_lineDraft != null)
            {
                AddSequence("Annonce de ligne au début de la course", _lineDraft.Intro, false);
                AddSequence("Accueil voyageurs (après l'annonce à l'arrêt, même rayon GPS)", _lineDraft.Welcome, false);
                AddSequence("Terminus", _lineDraft.Terminus, false);
            }
        }

        private IEnumerable<AnnouncementSequence> Sequences()
        {
            yield return _draft.Before; yield return _draft.Arrival;
            if (_lineDraft != null) { yield return _lineDraft.Intro; yield return _lineDraft.Welcome; yield return _lineDraft.Terminus; }
        }

        private void AddSequence(string title, AnnouncementSequence sequence, bool radius = true)
        {
            var panel = new StackPanel { Margin = new Thickness(10), IsEnabled = _lineDraft != null ? _lineDraft.Custom : _template || _draft.Custom };
            var enabled = new CheckBox { Content = title, IsChecked = sequence.Enabled, FontWeight = FontWeights.Bold };
            enabled.Click += (s, e) => sequence.Enabled = enabled.IsChecked == true;
            panel.Children.Add(Ui.Toolbar(enabled, Ui.Button("Écouter", (s, e) => Preview(sequence))));
            if (radius) panel.Children.Add(Ui.Toolbar(Ui.Text("Rayon (m)"), Number("Rayon GPS", sequence.DistanceMeters, 0, 2000, n => sequence.DistanceMeters = n)));
            var kinds = new[] { "TEXT", "STOP", "LINE", "DIRECTION", "TRAFFIC", "PAUSE", "EXISTING" };
            var labels = new[] { "Champ libre", "Nom d'arrêt", "Numéro de ligne", "Direction", "Info trafic", "Pause", "Annonce existante" };
            for (var index = 0; index < sequence.Blocks.Count; index++)
            {
                var position = index; var block = sequence.Blocks[index];
                var row = new WrapPanel { Margin = new Thickness(0, 5, 0, 5), Background = Ui.Panel };
                row.Children.Add(Ui.Text((index + 1) + ". " + labels[Array.IndexOf(kinds, block.Kind)], 12, true));
                if (block.Kind == "TEXT")
                {
                    var text = new TextBox { Text = block.Text, Width = 260, MaxLength = 500 };
                    text.TextChanged += (s, e) => block.Text = text.Text; row.Children.Add(text);
                }
                else if (block.Kind == "EXISTING")
                {
                    var existing = new ComboBox { Width = 240, ItemsSource = _config.Announcements.Select(a => a.Name).ToList(), SelectedIndex = _config.Announcements.FindIndex(a => a.Id == block.AnnouncementId) };
                    existing.SelectionChanged += (s, e) => { if (existing.SelectedIndex >= 0) block.AnnouncementId = _config.Announcements[existing.SelectedIndex].Id; };
                    row.Children.Add(existing);
                }
                else if (block.Kind != "PAUSE") row.Children.Add(Ui.Text(" : " + _modules.Text(block, _draft)));
                if (block.Kind == "PAUSE") { row.Children.Add(Ui.Text("ms")); row.Children.Add(Number("Pause ms", block.PauseMs, 0, 10000, n => block.PauseMs = n)); }
                else
                {
                    row.Children.Add(Ui.Text(" Vitesse %")); row.Children.Add(Number("Vitesse %", block.Rate, 50, 150, n => block.Rate = n));
                    row.Children.Add(Ui.Text(" Tonalité")); row.Children.Add(Number("Tonalité : grave (-) / aigu (+)", block.Pitch, -10, 10, n => block.Pitch = n));
                }
                row.Children.Add(Ui.Button("↑", (s, e) => { if (position == 0 || !Validate()) return; sequence.Blocks.RemoveAt(position); sequence.Blocks.Insert(position - 1, block); Draw(); }));
                row.Children.Add(Ui.Button("↓", (s, e) => { if (position == sequence.Blocks.Count - 1 || !Validate()) return; sequence.Blocks.RemoveAt(position); sequence.Blocks.Insert(position + 1, block); Draw(); }));
                row.Children.Add(Ui.Button("Retirer", (s, e) => { sequence.Blocks.Remove(block); Draw(); }));
                panel.Children.Add(row);
            }
            var kind = new ComboBox { ItemsSource = labels, SelectedIndex = 0, Width = 180 };
            panel.Children.Add(Ui.Toolbar(kind, Ui.Button("Ajouter un bloc", (s, e) =>
            {
                if (!Validate()) return;
                if (sequence.Blocks.Count >= 40) { Ui.Error("Maximum 40 blocs par module."); return; }
                sequence.Blocks.Add(new AnnouncementBlock { Kind = kinds[kind.SelectedIndex] }); Draw();
            })));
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
            var blocks = sequence.PlaybackBlocks(b =>
                _lineDraft != null && b.Kind == "LINE" ? _lineDraft.LineText :
                _lineDraft != null && b.Kind == "DIRECTION" ? _lineDraft.Destination : _modules.Text(b, _draft));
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
                var text = _lineDraft != null && block.Kind == "LINE" ? _lineDraft.LineText :
                    _lineDraft != null && block.Kind == "DIRECTION" ? _lineDraft.Destination : _modules.Text(block, _draft);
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
                    text = TtsEngine.Fill(announcement.Text, _draft.LineText, _draft.DirectionText, _draft.StopText, "", _draft.City);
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
