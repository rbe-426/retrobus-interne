using System;
using System.Collections.Generic;
using System.Collections.ObjectModel;
using System.Globalization;
using System.Linq;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Data;
using System.Windows.Input;
using System.Windows.Media;

namespace IneoRbe.Planning
{
    public sealed class StopRow
    {
        public string City { get; set; }
        public string Label { get; set; }
        public double Lat { get; set; }
        public double Lng { get; set; }
        public int? Offset { get; set; }
        public string Spoken { get; set; }
        public string SpokenCity { get; set; }
    }

    public sealed class CourseRow
    {
        public string LineId { get; set; }
        public string Direction { get; set; }
        public string DepartureTime { get; set; }
        // Recalage : terminus provisoire / arrêt de reprise, conservés à l'enregistrement du service.
        public int? EndStop { get; set; }
        public int? StartStop { get; set; }
        public string DepotLineId { get; set; }
        public string DepotDirection { get; set; }
        public int? DepotStop { get; set; }
    }
    public static class LineData
    {
        public static List<StopRow> ReadStops(object line, string key)
        {
            var rows = new List<StopRow>();
            foreach (var stop in Json.List(line, key))
            {
                rows.Add(new StopRow { City = Json.Str(stop, "city"), Label = Json.Str(stop, "label"), Lat = Json.Num(stop, "lat") ?? 0, Lng = Json.Num(stop, "lng") ?? 0, Spoken = Json.Str(stop, "spoken"), SpokenCity = Json.Str(stop, "spokenCity"), Offset = Json.Num(stop, "offset") == null ? (int?)null : (int)Json.Num(stop, "offset").Value });
            }
            return rows;
        }

        public static List<Point> ReadPath(object line, string key)
        {
            var points = new List<Point>();
            foreach (var item in Json.Arr(Json.Get(line, key)))
            {
                var pair = item as List<object>;
                if (pair == null || pair.Count < 2 || !(pair[0] is double) || !(pair[1] is double)) continue;
                points.Add(new Point((double)pair[0], (double)pair[1]));
            }
            return points;
        }

        public static List<object> StopsJson(IEnumerable<StopRow> stops)
        {
            return stops.Select(s =>
            {
                var item = new Dictionary<string, object> { { "city", s.City ?? string.Empty }, { "label", s.Label }, { "lat", s.Lat }, { "lng", s.Lng } };
                if (s.Offset.HasValue) item["offset"] = s.Offset.Value;
                if (!string.IsNullOrWhiteSpace(s.Spoken)) item["spoken"] = s.Spoken.Trim();
                if (!string.IsNullOrWhiteSpace(s.SpokenCity)) item["spokenCity"] = s.SpokenCity.Trim();
                return (object)item;
            }).ToList();
        }

        public static List<object> PathJson(IEnumerable<Point> path)
        {
            return path.Select(p => (object)new List<object> { Math.Round(p.X, 6), Math.Round(p.Y, 6) }).ToList();
        }

        public static List<CourseRow> ReadCourses(object mission)
        {
            var rows = new List<CourseRow>();
            foreach (var course in Json.List(mission, "courses"))
            {
                rows.Add(new CourseRow { LineId = Json.Str(course, "lineId"), Direction = Json.Str(course, "direction"), DepartureTime = Json.Str(course, "departureTime"), EndStop = Json.Num(course, "endStopIndex") == null ? (int?)null : (int)Json.Num(course, "endStopIndex").Value, StartStop = Json.Num(course, "startStopIndex") == null ? (int?)null : (int)Json.Num(course, "startStopIndex").Value, DepotLineId = Json.Str(course, "depotLineId"), DepotDirection = Json.Str(course, "depotDirection"), DepotStop = Json.Num(course, "depotStopIndex") == null ? (int?)null : (int)Json.Num(course, "depotStopIndex").Value });
            }
            return rows;
        }

        public static string DirectionLabel(string direction)
        {
            if (direction == "ALLER") return "Aller";
            if (direction == "RETOUR") return "Retour";
            return "HLP";
        }
    }

    // Liste des arrêts proches d'arrêts d'autres lignes : cocher ceux à fusionner.
    public sealed class MergeDialog : Window
    {
        private readonly List<KeyValuePair<CheckBox, MergeSuggestion>> _items = new List<KeyValuePair<CheckBox, MergeSuggestion>>();

        public List<MergeSuggestion> Selected { get { return _items.Where(i => i.Key.IsChecked == true).Select(i => i.Value).ToList(); } }

        public MergeDialog(Window owner, List<MergeSuggestion> suggestions)
        {
            Owner = owner;
            Title = "Correspondances : fusionner des arrêts";
            Width = 620; Height = 460;
            WindowStartupLocation = WindowStartupLocation.CenterOwner;
            var root = new DockPanel { Margin = new Thickness(12) };
            var note = Ui.Text("Ces arrêts sont proches d'arrêts d'autres lignes. Fusionner = même nom et même position pour toutes les lignes, le tracé est corrigé pour passer par l'arrêt, et les lignes se dessinent côte à côte.", 11, false, Ui.Muted);
            note.TextWrapping = TextWrapping.Wrap;
            DockPanel.SetDock(note, Dock.Top);
            root.Children.Add(note);
            var buttons = new StackPanel { Orientation = Orientation.Horizontal, HorizontalAlignment = HorizontalAlignment.Right, Margin = new Thickness(0, 10, 0, 0) };
            buttons.Children.Add(Ui.Button("Fusionner la sélection", (s, e) => { DialogResult = true; }, true));
            buttons.Children.Add(Ui.Button("Annuler", (s, e) => { DialogResult = false; }));
            DockPanel.SetDock(buttons, Dock.Bottom);
            root.Children.Add(buttons);
            var list = new StackPanel { Margin = new Thickness(0, 10, 0, 0) };
            foreach (var suggestion in suggestions)
            {
                var check = new CheckBox
                {
                    IsChecked = true,
                    Margin = new Thickness(0, 0, 0, 8),
                    Content = new TextBlock
                    {
                        TextWrapping = TextWrapping.Wrap,
                        Text = "« " + suggestion.Stop.Label + " » → « " + suggestion.Target.Label + " » (" + Math.Round(suggestion.Meters) + " m) avec " + string.Join(", ", suggestion.Lines.ToArray()),
                    },
                };
                _items.Add(new KeyValuePair<CheckBox, MergeSuggestion>(check, suggestion));
                list.Children.Add(check);
            }
            root.Children.Add(new ScrollViewer { VerticalScrollBarVisibility = ScrollBarVisibility.Auto, Content = list });
            Content = root;
        }
    }

    public sealed class OtherLine
    {
        public string Name;
        public Brush Color;
        public List<Point> Stops = new List<Point>();
        public List<StopRow> Rows = new List<StopRow>();
        public List<Point> Path = new List<Point>();
    }

    // Arrêt proche d'arrêts d'autres lignes : peut être fusionné en un arrêt commun (correspondance).
    public sealed class MergeSuggestion
    {
        public StopRow Stop;
        public StopRow Target;
        public double Meters;
        public List<string> Lines = new List<string>();
        public bool Identical;
    }

    // Éditeur d'itinéraire : tableau VILLE | ARRÊT | LATITUDE | LONGITUDE et carte OpenStreetMap (clic = arrêt ou point du tracé).
    public sealed class ItineraryDialog : Window
    {
        // Choix mémorisé pendant la session : 0 = normal, 1 = atténué, 2 = masqué.
        private static int _lastOthersMode = 1;
        private readonly List<OtherLine> _others;
        private readonly ComboBox _othersMode = new ComboBox { Width = 230, Margin = new Thickness(14, 0, 0, 0), VerticalAlignment = VerticalAlignment.Center };
        private readonly ObservableCollection<StopRow> _stops;
        private readonly List<Point> _path;
        private readonly MapControl _map = new MapControl { MinHeight = 300 };
        private readonly DataGrid _grid = new DataGrid { AutoGenerateColumns = false, CanUserAddRows = false, CanUserSortColumns = false, HeadersVisibility = DataGridHeadersVisibility.Column, SelectionMode = DataGridSelectionMode.Single };
        private readonly RadioButton _modeStops = new RadioButton { Content = "Clic sur la carte = ajouter un arrêt", IsChecked = true, Margin = new Thickness(0, 0, 14, 0) };
        private readonly RadioButton _modePath = new RadioButton { Content = "Clic sur la carte = tracer l'itinéraire" };
        private readonly TextBlock _hint = Ui.Text(string.Empty, 11, false, Ui.Muted);
        private readonly Brush _color;
        private bool _fitted;
        private readonly TextBlock _routeStatus = Ui.Text(string.Empty, 11, true, Ui.Muted);
        private readonly ListBox _suggestionList = new ListBox { Height = 110, Margin = new Thickness(0, 6, 0, 0), Visibility = Visibility.Collapsed };
        private readonly List<Dictionary<string, object>> _suggestions = new List<Dictionary<string, object>>();
        private readonly System.Windows.Threading.DispatcherTimer _routeTimer = new System.Windows.Threading.DispatcherTimer { Interval = TimeSpan.FromMilliseconds(900) };
        private List<Point> _road = new List<Point>();
        private string _roadSignature = string.Empty;
        private string _requestedSignature = string.Empty;
        // Gabarit du véhicule (mètres / tonnes) mémorisé pendant la session et transmis au calcul d'itinéraire bus.
        private static string _gHeight = "3.3", _gWidth = "2.55", _gLength = "12", _gWeight = "18";
        private readonly TextBox _heightBox = new TextBox { Width = 42, Text = _gHeight, Margin = new Thickness(0, 0, 8, 0), ToolTip = "Hauteur (m)" };
        private readonly TextBox _widthBox = new TextBox { Width = 42, Text = _gWidth, Margin = new Thickness(0, 0, 8, 0), ToolTip = "Largeur (m)" };
        private readonly TextBox _lengthBox = new TextBox { Width = 42, Text = _gLength, Margin = new Thickness(0, 0, 8, 0), ToolTip = "Longueur (m)" };
        private readonly TextBox _weightBox = new TextBox { Width = 42, Text = _gWeight, Margin = new Thickness(0, 0, 8, 0), ToolTip = "Poids (t)" };
        private readonly CheckBox _satellite = new CheckBox { Content = "Vue satellite", Margin = new Thickness(14, 0, 0, 0), VerticalAlignment = VerticalAlignment.Center };
        private readonly ComboBox _labelMode = new ComboBox { Width = 190, Margin = new Thickness(14, 0, 0, 0), VerticalAlignment = VerticalAlignment.Center };
        private StopRow _moveStop;
        private int _movePath = -1;
        private Point _moveOrigin;

        public List<StopRow> Stops { get { return _stops.ToList(); } }
        public List<Point> Path { get { return new List<Point>(_path); } }

        public ItineraryDialog(Window owner, string title, string colorHex, List<StopRow> stops, List<Point> path, List<OtherLine> others = null)
        {
            _others = others;
            _map.SideBySide = true;
            Title = title;
            Width = 1120; Height = 700;
            WindowStartupLocation = WindowStartupLocation.CenterOwner;
            _color = Ui.Brush(string.IsNullOrEmpty(colorHex) ? "#9F063A" : colorHex);
            _stops = new ObservableCollection<StopRow>(stops);
            _path = new List<Point>(path);

            var root = new Grid { Margin = new Thickness(12) };
            root.RowDefinitions.Add(new RowDefinition { Height = new GridLength(1, GridUnitType.Star) });
            root.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });
            root.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(470) });
            root.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(12) });
            root.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });

            var left = new DockPanel();
            var tools = new WrapPanel { Margin = new Thickness(0, 0, 0, 8) };
            tools.Children.Add(Ui.Button("Chercher un lieu…", (s, e) => SearchPlace()));
            if (_others != null && _others.Count > 0) tools.Children.Add(Ui.Button("Correspondances…", (s, e) => ReviewMerges()));
            tools.Children.Add(Ui.Button("Fiche horaire (PDF)…", (s, e) => ImportTimetable()));
            tools.Children.Add(Ui.Button("Exporter arrêts (CSV)…", (s, e) => ExportStops()));
            tools.Children.Add(Ui.Button("Importer arrêts…", (s, e) => ImportStops(false)));
            tools.Children.Add(Ui.Button("Importer en sens inverse…", (s, e) => ImportStops(true)));
            tools.Children.Add(Ui.Button("Supprimer l'arrêt", (s, e) => RemoveSelected()));
            tools.Children.Add(Ui.Button("▲", (s, e) => Move(-1)));
            tools.Children.Add(Ui.Button("▼", (s, e) => Move(1)));
            DockPanel.SetDock(tools, Dock.Top);
            left.Children.Add(tools);
            BuildGrid();
            left.Children.Add(_grid);
            Grid.SetRow(left, 0); Grid.SetColumn(left, 0);
            root.Children.Add(left);

            var right = new DockPanel();
            var modes = new WrapPanel { Margin = new Thickness(0, 0, 0, 8) };
            modes.Children.Add(_modeStops);
            modes.Children.Add(_modePath);
            modes.Children.Add(Ui.Button("Annuler le dernier point", (s, e) => UndoPath()));
            modes.Children.Add(Ui.Button("Effacer le tracé", (s, e) => { _path.Clear(); _segments.Clear(); Refresh(); }));
            modes.Children.Add(Ui.Button("Figer le tracé sur la route", (s, e) => FreezeRoad()));
            modes.Children.Add(Ui.Button("Recalculer le tracé", (s, e) => RecalcRoad()));
            modes.Children.Add(Ui.Button("Exporter le plan (PDF)…", (s, e) => ExportPdf()));
            modes.Children.Add(_satellite);
            _labelMode.Items.Add("Noms d'arrêts : normaux"); _labelMode.Items.Add("Noms d'arrêts : atténués"); _labelMode.Items.Add("Noms d'arrêts : masqués");
            _labelMode.SelectedIndex = 0;
            _labelMode.SelectionChanged += (s, e) => { _map.LabelMode = _labelMode.SelectedIndex; _map.Render(); };
            modes.Children.Add(_labelMode);
            var gauge = new StackPanel { Orientation = Orientation.Horizontal, Margin = new Thickness(14, 0, 0, 0), VerticalAlignment = VerticalAlignment.Center };
            gauge.Children.Add(Ui.Text("Gabarit bus H/L/Lg (m), poids (t) : ", 11, false, Ui.Muted));
            gauge.Children.Add(_heightBox); gauge.Children.Add(_widthBox); gauge.Children.Add(_lengthBox); gauge.Children.Add(_weightBox);
            modes.Children.Add(gauge);
            if (_others != null && _others.Count > 0)
            {
                _othersMode.Items.Add("Autres lignes : affichage normal");
                _othersMode.Items.Add("Autres lignes : atténuées");
                _othersMode.Items.Add("Autres lignes : masquées");
                _othersMode.SelectedIndex = _lastOthersMode;
                _othersMode.SelectionChanged += (s, e) => { _lastOthersMode = _othersMode.SelectedIndex; Refresh(); };
                modes.Children.Add(_othersMode);
            }
            DockPanel.SetDock(modes, Dock.Top);
            right.Children.Add(modes);
            DockPanel.SetDock(_hint, Dock.Bottom);
            _hint.Margin = new Thickness(0, 6, 0, 0);
            right.Children.Add(_hint);
            DockPanel.SetDock(_suggestionList, Dock.Bottom);
            right.Children.Add(_suggestionList);
            DockPanel.SetDock(_routeStatus, Dock.Bottom);
            _routeStatus.Margin = new Thickness(0, 6, 0, 0);
            right.Children.Add(_routeStatus);
            right.Children.Add(_map);
            Grid.SetRow(right, 0); Grid.SetColumn(right, 2);
            root.Children.Add(right);

            var buttons = new StackPanel { Orientation = Orientation.Horizontal, HorizontalAlignment = HorizontalAlignment.Right, Margin = new Thickness(0, 12, 0, 0) };
            buttons.Children.Add(Ui.Button("Valider l'itinéraire", (s, e) => Accept(), true));
            buttons.Children.Add(Ui.Button("Annuler", (s, e) => { DialogResult = false; }));
            Grid.SetRow(buttons, 1); Grid.SetColumnSpan(buttons, 3);
            root.Children.Add(buttons);
            Content = root;

            _map.MapClicked += OnMapClicked;
            _map.MapRightClicked += OnMapRightClicked;
            _map.MapHover += OnMapHover;
            PreviewKeyDown += (s, e) => { if (e.Key == Key.Escape && IsMoving) { CancelMove(); e.Handled = true; } };
            _satellite.Checked += (s, e) => _map.Satellite = true;
            _satellite.Unchecked += (s, e) => _map.Satellite = false;
            TextChangedEventHandler gaugeChanged = (s, e) => { _gHeight = _heightBox.Text; _gWidth = _widthBox.Text; _gLength = _lengthBox.Text; _gWeight = _weightBox.Text; if (IsLoaded) Refresh(); };
            _heightBox.TextChanged += gaugeChanged; _widthBox.TextChanged += gaugeChanged; _lengthBox.TextChanged += gaugeChanged; _weightBox.TextChanged += gaugeChanged;
            _routeTimer.Tick += (s, e) => { _routeTimer.Stop(); RequestRoad(); };
            _grid.SelectionChanged += (s, e) => Refresh();
            _suggestionList.MouseDoubleClick += (s, e) => ApplySuggestion(_suggestionList.SelectedIndex);
            _grid.CellEditEnding += (s, e) => Dispatcher.BeginInvoke(new Action(Refresh));
            _modeStops.Checked += (s, e) => UpdateHint();
            _modePath.Checked += (s, e) => UpdateHint();
            UpdateHint();
            Loaded += (s, e) => { Fit(); Refresh(); };
            _map.SizeChanged += (s, e) => { if (!_fitted && _map.ActualWidth > 50) { Fit(); Refresh(); } };
        }

        private void BuildGrid()
        {
            _grid.ItemsSource = _stops;
            _grid.Columns.Add(new DataGridTextColumn { Header = "Ville", Binding = new Binding("City"), Width = 110 });
            _grid.Columns.Add(new DataGridTextColumn { Header = "Arrêt", Binding = new Binding("Label"), Width = 140 });
            _grid.Columns.Add(new DataGridTextColumn { Header = "Latitude", Binding = new Binding("Lat") { ConverterCulture = CultureInfo.InvariantCulture, StringFormat = "0.000000" }, Width = 90 });
            _grid.Columns.Add(new DataGridTextColumn { Header = "Longitude", Binding = new Binding("Lng") { ConverterCulture = CultureInfo.InvariantCulture, StringFormat = "0.000000" }, Width = 90 });
            _grid.Columns.Add(new DataGridTextColumn { Header = "+ min", Binding = new Binding("Offset"), Width = 55 });
            _grid.Columns.Add(new DataGridTextColumn { Header = "Prononciation arrêt (voix)", Binding = new Binding("Spoken"), Width = 140 });
            _grid.Columns.Add(new DataGridTextColumn { Header = "Prononciation ville (voix)", Binding = new Binding("SpokenCity"), Width = 140 });
        }

        private void UpdateHint()
        {
            _hint.Text = _modeStops.IsChecked == true
                ? "Chaque clic ajoute un arrêt en bas du tableau. Renommez la ville et l'arrêt dans le tableau. Molette = zoom, glisser = déplacer."
                : "Chaque clic ajoute un point du tracé, relié en ligne droite au précédent : multipliez les points dans les courbes. Le tracé est libre (sites propres, voies privées) et n'empêche pas la détection du véhicule sur l'itinéraire. Sans tracé, la carte suit la route en bus entre les arrêts (calcul serveur) et propose des optimisations.";
        }

        private void Fit()
        {
            if (_map.ActualWidth < 50) return;
            _fitted = true;
            var points = _stops.Select(s => new Point(s.Lat, s.Lng)).Concat(_path).ToList();
            if (points.Count == 0 && _others != null)
                foreach (var other in _others) points.AddRange(other.Path.Count >= 2 ? other.Path : other.Stops);
            if (points.Count > 0) _map.FitTo(points);
            else _map.SetView(48.62, 2.35, 10);
        }

        private void Refresh()
        {
            _map.Markers.Clear();
            _map.Lines.Clear();
            var mode = _othersMode == null ? 1 : _othersMode.SelectedIndex;
            if (_others != null && mode != 2)
            {
                var dim = mode == 1;
                foreach (var other in _others)
                {
                    var otherPoints = other.Path.Count >= 2 ? other.Path : other.Stops;
                    if (otherPoints.Count >= 2) _map.Lines.Add(new MapLine { LatLng = new List<Point>(otherPoints), Color = other.Color, Thickness = dim ? 3 : 4, Opacity = dim ? 0.3 : 0.85 });
                    foreach (var stop in other.Stops)
                        _map.Markers.Add(new MapMarker { Lat = stop.X, Lng = stop.Y, Color = other.Color, Size = dim ? 8 : 10, Opacity = dim ? 0.35 : 0.9 });
                }
            }
            var number = 1;
            foreach (var stop in _stops)
            {
                var shared = _others == null ? new List<string>() : _others.Where(o => o.Rows.Any(r => SamePlace(r, stop))).Select(o => o.Name).Distinct().ToList();
                var label = number + ". " + stop.Label + (shared.Count > 0 ? "  ⇄ " + string.Join(", ", shared.ToArray()) : string.Empty);
                if (ReferenceEquals(stop, _grid.SelectedItem)) _map.Markers.Add(new MapMarker { Lat = stop.Lat, Lng = stop.Lng, Color = Brushes.Orange, Size = 34, Opacity = 0.6 });
                _map.Markers.Add(new MapMarker { Lat = stop.Lat, Lng = stop.Lng, Label = label, Color = _color, Size = shared.Count > 0 ? 20 : 14 });
                number++;
            }
            var signature = StopsSignature();
            var roadFresh = _road.Count >= 2 && signature == _roadSignature;
            var points = _path.Count >= 2 ? _path : (roadFresh ? _road : _stops.Select(s => new Point(s.Lat, s.Lng)).ToList());
            if (points.Count >= 2) _map.Lines.Add(new MapLine { LatLng = new List<Point>(points), Color = _color });
            _map.Render();
            if (signature != _requestedSignature)
            {
                _requestedSignature = signature;
                _routeTimer.Stop();
                if (_stops.Count >= 2) { _routeStatus.Text = "Calcul de l'itinéraire bus…"; _routeTimer.Start(); }
                else { _routeStatus.Text = string.Empty; _road = new List<Point>(); _suggestions.Clear(); _suggestionList.Items.Clear(); _suggestionList.Visibility = Visibility.Collapsed; }
            }
        }

        private string StopsSignature()
        {
            return string.Join(";", _stops.Select(s => Coord(new Point(s.Lat, s.Lng))).ToArray()) + "|" + _gHeight + "/" + _gWidth + "/" + _gLength + "/" + _gWeight;
        }

        private static double? Gauge(string text)
        {
            double value;
            return double.TryParse((text ?? string.Empty).Replace(',', '.'), NumberStyles.Float, CultureInfo.InvariantCulture, out value) && value > 0 ? (double?)value : null;
        }

        private Dictionary<string, object> VehicleBody()
        {
            var vehicle = new Dictionary<string, object>();
            if (Gauge(_gHeight).HasValue) vehicle["heightM"] = Gauge(_gHeight).Value;
            if (Gauge(_gWidth).HasValue) vehicle["widthM"] = Gauge(_gWidth).Value;
            if (Gauge(_gLength).HasValue) vehicle["lengthM"] = Gauge(_gLength).Value;
            if (Gauge(_gWeight).HasValue) vehicle["weightT"] = Gauge(_gWeight).Value;
            return vehicle;
        }

        private static List<Point> ReadRoad(object result)
        {
            var road = new List<Point>();
            foreach (var item in Json.List(result, "path"))
            {
                var pair = Json.Arr(item);
                if (pair.Count < 2) continue;
                road.Add(new Point(Convert.ToDouble(pair[0], CultureInfo.InvariantCulture), Convert.ToDouble(pair[1], CultureInfo.InvariantCulture)));
            }
            return road;
        }

        // Itinéraire routier bus (voies de transport urbain, sens interdits, restrictions) calculé par le serveur ; la carte ne relie plus les arrêts à vol d'oiseau.
        private void RequestRoad()
        {
            if (_stops.Count < 2) return;
            var signature = StopsSignature();
            var points = _stops.Select(s => (object)new Dictionary<string, object> { { "lat", s.Lat }, { "lng", s.Lng }, { "label", s.Label ?? string.Empty } }).ToList();
            var body = new Dictionary<string, object> { { "points", points }, { "vehicle", VehicleBody() } };
            Ui.Run(Dispatcher, () => Api.Send("POST", "/ineo/bus-route", body), result =>
            {
                if (signature != StopsSignature()) return;
                _road = ReadRoad(result);
                _roadSignature = signature;
                var engine = Json.Str(result, "engine");
                var km = Json.Num(result, "totalKm") ?? 0;
                var minutes = Json.Num(result, "totalMinutes") ?? 0;
                var failed = Json.List(result, "failedLegs").Count;
                var heavy = Json.Num(result, "heavyConflicts") ?? 0;
                var text = engine == "bus" ? "Itinéraire bus sur route" : engine == "car" ? "Itinéraire routier (voitures, profil bus indisponible)" : "Vol d'oiseau (aucun moteur routier joignable)";
                text += " : " + km.ToString("0.0", CultureInfo.CurrentCulture) + " km, " + minutes.ToString("0", CultureInfo.CurrentCulture) + " min";
                if (failed > 0) text += " — " + failed + " tronçon(s) impossible(s) en bus";
                if (heavy > 0) text += " — " + heavy + " passage(s) interdit(s) aux poids lourds évité(s)/signalé(s)";
                _routeStatus.Text = text;
                _routeStatus.Foreground = failed > 0 || engine == "straight" ? Brushes.Firebrick : Ui.Muted;
                _suggestions.Clear();
                _suggestionList.Items.Clear();
                foreach (var item in Json.List(result, "suggestions"))
                {
                    var suggestion = Json.Obj(item);
                    if (suggestion == null) continue;
                    _suggestions.Add(suggestion);
                    var action = Json.Str(suggestion, "action.label");
                    _suggestionList.Items.Add(Json.Str(suggestion, "message") + (string.IsNullOrEmpty(action) ? string.Empty : "  → double-clic : " + action));
                }
                _suggestionList.Visibility = _suggestions.Count > 0 ? Visibility.Visible : Visibility.Collapsed;
                Refresh();
            }, error => { _routeStatus.Text = "Itinéraire routier indisponible : " + error; _routeStatus.Foreground = Brushes.Firebrick; });
        }

        private void ApplySuggestion(int index)
        {
            if (index < 0 || index >= _suggestions.Count) return;
            var suggestion = _suggestions[index];
            var type = Json.Str(suggestion, "action.type");
            var target = (int)(Json.Num(suggestion, "action.index") ?? -1);
            if (type == "snap" && target >= 0 && target < _stops.Count)
            {
                var old = _stops[target];
                _stops[target] = new StopRow { City = old.City, Label = old.Label, Lat = Math.Round(Json.Num(suggestion, "action.lat") ?? old.Lat, 6), Lng = Math.Round(Json.Num(suggestion, "action.lng") ?? old.Lng, 6) };
            }
            else if (type == "remove" && target >= 0 && target < _stops.Count)
            {
                _stops.RemoveAt(target);
            }
            else if (type == "reorder")
            {
                var order = Json.List(suggestion, "action.order").Select(o => Convert.ToInt32(o, CultureInfo.InvariantCulture)).ToList();
                if (order.Count != _stops.Count || order.Any(o => o < 0 || o >= _stops.Count)) return;
                var copy = _stops.ToList();
                _stops.Clear();
                foreach (var i in order) _stops.Add(copy[i]);
            }
            else return;
            _suggestions.Clear();
            _suggestionList.Items.Clear();
            _suggestionList.Visibility = Visibility.Collapsed;
            Refresh();
        }

        // Remplace le tracé libre par le tracé routier calculé (modifiable ensuite point par point).
        // Fiche horaire PDF : le serveur lit la grille et renvoie le décalage (minutes) de chaque arrêt depuis le départ.
        private void ImportTimetable()
        {
            if (_stops.Count < 2) { Ui.Error("Ajoutez au moins 2 arrêts avant d'importer une fiche horaire."); return; }
            var dialog = new Microsoft.Win32.OpenFileDialog { Filter = "Fiche horaire PDF|*.pdf", Title = "Fiche horaire" };
            if (dialog.ShowDialog(this) != true) return;
            string pdf;
            try { pdf = Convert.ToBase64String(System.IO.File.ReadAllBytes(dialog.FileName)); }
            catch (Exception ex) { Ui.Error("Lecture du fichier impossible : " + ex.Message); return; }
            var body = new Dictionary<string, object> { { "pdf", pdf }, { "stops", _stops.Select(s => (object)new Dictionary<string, object> { { "city", s.City ?? string.Empty }, { "label", s.Label } }).ToList() } };
            _routeStatus.Text = "Lecture de la fiche horaire…";
            Ui.Run(Dispatcher, () => Api.Send("POST", "/ineo/timetable-import", body), result =>
            {
                var offsets = Json.Arr(Json.Get(result, "offsets"));
                for (var i = 0; i < _stops.Count && i < offsets.Count; i++) _stops[i].Offset = offsets[i] is double ? (int?)(int)(double)offsets[i] : null;
                _grid.Items.Refresh();
                var departures = Json.Get(result, "departures") as Dictionary<string, object>;
                var summary = new List<string>();
                if (departures != null) foreach (var pair in departures) { var list = Json.Arr(pair.Value); if (list.Count > 0) summary.Add(pair.Key + " : " + list.Count + " départs, de " + list[0] + " à " + list[list.Count - 1]); }
                _routeStatus.Text = "Fiche horaire importée : " + (int)(Json.Num(result, "matched") ?? 0) + "/" + _stops.Count + " arrêts reconnus.";
                System.Windows.MessageBox.Show(this, "Fiche horaire importée : " + (int)(Json.Num(result, "matched") ?? 0) + " arrêt(s) reconnu(s) sur " + _stops.Count + ".\n\n" + string.Join("\n", summary.ToArray())
                    + "\n\nLes heures de passage seront calculées à partir de l'heure de départ de chaque course. Validez l'itinéraire pour enregistrer.", "Fiche horaire", MessageBoxButton.OK, MessageBoxImage.Information);
            }, error => { _routeStatus.Text = string.Empty; Ui.Error(error); });
        }

        // Recalcule tout le tracé depuis les arrêts actuels (remplace le tracé enregistré, y compris les anciens demi-tours).
        private void RecalcRoad()
        {
            if (_stops.Count < 2) { Ui.Error("Ajoutez au moins 2 arrêts."); return; }
            if (_path.Count > 0 && !Ui.Confirm("Remplacer le tracé actuel par un nouveau calcul complet depuis les arrêts ?")) return;
            var points = _stops.Select(s => (object)new Dictionary<string, object> { { "lat", s.Lat }, { "lng", s.Lng }, { "label", s.Label ?? string.Empty } }).ToList();
            var body = new Dictionary<string, object> { { "points", points }, { "vehicle", VehicleBody() }, { "analyze", false } };
            _routeStatus.Text = "Recalcul du tracé…";
            Ui.Run(Dispatcher, () => Api.Send("POST", "/ineo/bus-route", body), result =>
            {
                var road = ReadRoad(result);
                if (road.Count < 2 || Json.Str(result, "engine") == "straight") { _routeStatus.Text = string.Empty; Ui.Error("Aucun itinéraire routier trouvé."); return; }
                _path.Clear();
                _segments.Clear();
                AddPathPoints(road);
                _routeStatus.Text = "Tracé recalculé : " + (Json.Num(result, "totalKm") ?? 0).ToString("0.0", CultureInfo.CurrentCulture) + " km.";
                Refresh();
            }, error => { _routeStatus.Text = string.Empty; Ui.Error(error); });
        }

        private void FreezeRoad()
        {
            var selected = _grid.SelectedIndex;
            if (selected > 0 && selected < _stops.Count - 1) { FreezeFrom(selected); return; }
            if (_road.Count < 2 || StopsSignature() != _roadSignature) { Ui.Error("Attendez la fin du calcul de l'itinéraire routier."); return; }
            if (_path.Count > 0 && !Ui.Confirm("Remplacer le tracé actuel par l'itinéraire routier ?")) return;
            _path.Clear();
            _segments.Clear();
            AddPathPoints(_road);
            Refresh();
        }

        // Arrêt sélectionné : seul le tronçon depuis cet arrêt jusqu'au terminus est recalculé sur la route, le début du tracé reste intact.
        private void FreezeFrom(int index)
        {
            var from = _stops[index];
            var origin = new Point(from.Lat, from.Lng);
            var tail = _stops.Skip(index).Select(s => (object)new Dictionary<string, object> { { "lat", s.Lat }, { "lng", s.Lng }, { "label", s.Label ?? string.Empty } }).ToList();
            var body = new Dictionary<string, object> { { "points", tail }, { "vehicle", VehicleBody() }, { "analyze", false } };
            var before = _stops.Take(index).Select(s => new Point(s.Lat, s.Lng)).ToList();
            var baseLine = _path.Count >= 2 ? new List<Point>(_path) : (_road.Count >= 2 && StopsSignature() == _roadSignature ? new List<Point>(_road) : before);
            _routeStatus.Text = "Calcul du tracé depuis « " + from.Label + " »…";
            Ui.Run(Dispatcher, () => Api.Send("POST", "/ineo/bus-route", body), result =>
            {
                var road = ReadRoad(result);
                if (road.Count < 2 || Json.Str(result, "engine") == "straight") { _routeStatus.Text = string.Empty; Ui.Error("Aucun itinéraire routier trouvé depuis cet arrêt."); return; }
                var cut = 0; var best = double.MaxValue;
                for (var i = 0; i < baseLine.Count; i++)
                {
                    var d = Meters(baseLine[i].X, baseLine[i].Y, origin.X, origin.Y);
                    if (d < best) { best = d; cut = i; }
                }
                var keep = baseLine.Take(cut).ToList();
                _path.Clear();
                _path.AddRange(keep);
                _path.AddRange(road);
                _segments.Clear();
                _routeStatus.Text = "Tracé recalculé depuis « " + from.Label + " » ; le début de la ligne est conservé.";
                Refresh();
            }, error => { _routeStatus.Text = string.Empty; Ui.Error(error); });
        }

        private bool IsMoving { get { return _moveStop != null || _movePath >= 0 || _viaFrom >= 0; } }

        private int _viaFrom = -1;
        private int _viaCutA, _viaCutB;

        // Indice, dans le tracé, du point le plus proche de chaque arrêt (en avançant dans le tracé, dans l'ordre des arrêts).
        private List<int> StopCuts()
        {
            var cuts = new List<int>();
            var from = 0;
            foreach (var s in _stops)
            {
                var best = double.MaxValue; var idx = from;
                for (var i = from; i < _path.Count; i++)
                {
                    var d = Meters(s.Lat, s.Lng, _path[i].X, _path[i].Y);
                    if (d < best) { best = d; idx = i; }
                }
                cuts.Add(idx);
                from = idx;
            }
            return cuts;
        }

        // Tronçon entre deux arrêts : l'utilisateur clique un point de passage (site propre, autre rue), le tronçon est recalculé via ce point.
        private void BeginReroute(int pathIndex)
        {
            var cuts = StopCuts();
            var leg = -1;
            for (var i = 0; i < cuts.Count - 1; i++) if (cuts[i] <= pathIndex) leg = i;
            if (leg < 0 || cuts[leg + 1] <= cuts[leg]) { Ui.Error("Tronçon introuvable : calculez d'abord le tracé (Recalculer le tracé)."); return; }
            _viaFrom = leg; _viaCutA = cuts[leg]; _viaCutB = cuts[leg + 1];
            _hint.Text = "Tronçon « " + _stops[leg].Label + " → " + _stops[leg + 1].Label + " » : cliquez sur la carte le point par où il doit passer (site propre, autre rue). Échap ou clic droit = annuler.";
        }

        private void ApplyReroute(double lat, double lng)
        {
            var leg = _viaFrom; var a = _viaCutA; var b = _viaCutB;
            _viaFrom = -1;
            UpdateHint();
            var points = new List<object>
            {
                new Dictionary<string, object> { { "lat", _stops[leg].Lat }, { "lng", _stops[leg].Lng }, { "label", _stops[leg].Label ?? string.Empty } },
                new Dictionary<string, object> { { "lat", Math.Round(lat, 6) }, { "lng", Math.Round(lng, 6) }, { "label", "Passage" } },
                new Dictionary<string, object> { { "lat", _stops[leg + 1].Lat }, { "lng", _stops[leg + 1].Lng }, { "label", _stops[leg + 1].Label ?? string.Empty } },
            };
            var body = new Dictionary<string, object> { { "points", points }, { "vehicle", VehicleBody() }, { "analyze", false } };
            _routeStatus.Text = "Recalcul du tronçon…";
            Ui.Run(Dispatcher, () => Api.Send("POST", "/ineo/bus-route", body), result =>
            {
                var road = ReadRoad(result);
                if (road.Count < 2 || Json.Str(result, "engine") == "straight" || b >= _path.Count) { _routeStatus.Text = string.Empty; Ui.Error("Aucun itinéraire trouvé par ce point."); return; }
                var next = new List<Point>(_path.Take(a));
                next.AddRange(road);
                next.AddRange(_path.Skip(b + 1));
                _path.Clear();
                _path.AddRange(next);
                _segments.Clear();
                _routeStatus.Text = "Tronçon « " + _stops[leg].Label + " → " + _stops[leg + 1].Label + " » recalculé par le point choisi.";
                Refresh();
            }, error => { _routeStatus.Text = string.Empty; Ui.Error(error); });
        }

        private void OnMapRightClicked(double lat, double lng)
        {
            if (IsMoving) { CancelMove(); return; }
            var radius = _map.MetersPerPixel(lat) * 16;
            StopRow stop = null; var best = radius;
            foreach (var s in _stops)
            {
                var d = Meters(lat, lng, s.Lat, s.Lng);
                if (d < best) { best = d; stop = s; }
            }
            var pathIndex = -1;
            if (stop == null)
            {
                for (var i = 0; i < _path.Count; i++)
                {
                    var d = Meters(lat, lng, _path[i].X, _path[i].Y);
                    if (d < best) { best = d; pathIndex = i; }
                }
            }
            if (stop == null && pathIndex < 0) return;
            var menu = new ContextMenu();
            var item = new MenuItem { Header = "Déplacer sur la carte" };
            item.Click += (s, e) =>
            {
                _moveStop = stop; _movePath = pathIndex;
                _moveOrigin = stop != null ? new Point(stop.Lat, stop.Lng) : _path[pathIndex];
                if (stop != null) _grid.SelectedItem = stop;
                _hint.Text = "Déplacement : le point suit le curseur. Clic = poser, Échap ou clic droit = annuler.";
            };
            menu.Items.Add(item);
            if (stop == null)
            {
                var reroute = new MenuItem { Header = "Faire passer ce tronçon ailleurs (site propre, autre rue)…" };
                var index = pathIndex;
                reroute.Click += (s, e) => BeginReroute(index);
                menu.Items.Add(reroute);
            }
            menu.IsOpen = true;
        }

        private void OnMapHover(double lat, double lng)
        {
            if (!IsMoving) return;
            var point = new Point(Math.Round(lat, 6), Math.Round(lng, 6));
            if (_moveStop != null) { _moveStop.Lat = point.X; _moveStop.Lng = point.Y; _grid.Items.Refresh(); }
            else if (_movePath >= 0 && _movePath < _path.Count) _path[_movePath] = point;
            Refresh();
        }

        private void CancelMove()
        {
            if (_moveStop != null) { _moveStop.Lat = _moveOrigin.X; _moveStop.Lng = _moveOrigin.Y; _grid.Items.Refresh(); }
            else if (_movePath >= 0 && _movePath < _path.Count) _path[_movePath] = _moveOrigin;
            EndMove();
        }

        private void EndMove()
        {
            _moveStop = null; _movePath = -1; _viaFrom = -1;
            UpdateHint();
            Refresh();
        }

        // Plan en PDF : carte telle qu'affichée (fond, tracé, arrêts) puis liste des arrêts.
        private void ExportPdf()
        {
            _grid.CommitEdit(DataGridEditingUnit.Row, true);
            var dialog = new Microsoft.Win32.SaveFileDialog { Filter = "PDF|*.pdf", FileName = SafeFileName(Title) + ".pdf", Title = "Exporter le plan" };
            var plan = new PlanExportDialog(this, _map);
            if (plan.ShowDialog() != true) return;
            if (dialog.ShowDialog(this) != true) return;
            try
            {
                var jpeg = plan.Jpeg;
                var lines = _stops.Select((s, i) => (i + 1) + ". " + (string.IsNullOrEmpty(s.City) ? string.Empty : s.City + " – ") + s.Label).ToList();
                System.IO.File.WriteAllBytes(dialog.FileName, PdfPlan.Build(Title, jpeg, plan.ImageWidth, plan.ImageHeight, lines, _map.Satellite ? "Fond : Esri, Maxar, Earthstar Geographics" : "Fond : © contributeurs OpenStreetMap", plan.Portrait));
                _routeStatus.Text = "Plan exporté : " + dialog.FileName;
            }
            catch (Exception ex) { Ui.Error("Export impossible : " + ex.Message); }
        }

        // Liste d'arrêts en CSV (UTF-8, séparateur ;, décimale .) : réimportable dans un autre itinéraire (retour) et dans les devis URBEX.
        private void ExportStops()
        {
            _grid.CommitEdit(DataGridEditingUnit.Row, true);
            if (_stops.Count == 0) { Ui.Error("Aucun arrêt à exporter."); return; }
            var dialog = new Microsoft.Win32.SaveFileDialog { Filter = "CSV|*.csv", FileName = SafeFileName(Title) + " - arrêts.csv", Title = "Exporter les arrêts" };
            if (dialog.ShowDialog(this) != true) return;
            try
            {
                var rows = new List<string> { "ordre;ville;arret;latitude;longitude;minutes" };
                for (var i = 0; i < _stops.Count; i++)
                {
                    var s = _stops[i];
                    rows.Add(string.Join(";", new[] { (i + 1).ToString(CultureInfo.InvariantCulture), CsvCell(s.City), CsvCell(s.Label), s.Lat.ToString("0.000000", CultureInfo.InvariantCulture), s.Lng.ToString("0.000000", CultureInfo.InvariantCulture), s.Offset.HasValue ? s.Offset.Value.ToString(CultureInfo.InvariantCulture) : string.Empty }));
                }
                System.IO.File.WriteAllText(dialog.FileName, string.Join("\r\n", rows.ToArray()) + "\r\n", new System.Text.UTF8Encoding(true));
                _routeStatus.Text = _stops.Count + " arrêt(s) exporté(s) : " + dialog.FileName;
            }
            catch (Exception ex) { Ui.Error("Export impossible : " + ex.Message); }
        }

        private static string CsvCell(string value)
        {
            value = (value ?? string.Empty).Replace("\r", " ").Replace("\n", " ");
            return value.IndexOfAny(new[] { ';', '"' }) >= 0 ? "\"" + value.Replace("\"", "\"\"") + "\"" : value;
        }

        private static List<string> CsvSplit(string line, char separator)
        {
            var cells = new List<string>();
            var sb = new System.Text.StringBuilder();
            var quoted = false;
            for (var i = 0; i < line.Length; i++)
            {
                var c = line[i];
                if (quoted) { if (c == '"' && i + 1 < line.Length && line[i + 1] == '"') { sb.Append('"'); i++; } else if (c == '"') quoted = false; else sb.Append(c); }
                else if (c == '"') quoted = true;
                else if (c == separator) { cells.Add(sb.ToString().Trim()); sb.Length = 0; }
                else sb.Append(c);
            }
            cells.Add(sb.ToString().Trim());
            return cells;
        }

        private static bool TryNum(string text, out double value)
        {
            return double.TryParse((text ?? string.Empty).Replace(',', '.'), NumberStyles.Float, CultureInfo.InvariantCulture, out value);
        }

        // Import d'une liste d'arrêts CSV (colonnes repérées par leur titre : ville, arret/nom, latitude, longitude, minutes). reverse = trajet retour.
        private void ImportStops(bool reverse)
        {
            var dialog = new Microsoft.Win32.OpenFileDialog { Filter = "CSV|*.csv;*.txt", Title = reverse ? "Importer les arrêts en sens inverse" : "Importer des arrêts" };
            if (dialog.ShowDialog(this) != true) return;
            List<StopRow> imported;
            try { imported = ParseStops(System.IO.File.ReadAllLines(dialog.FileName, System.Text.Encoding.UTF8)); }
            catch (Exception ex) { Ui.Error("Lecture impossible : " + ex.Message); return; }
            if (imported.Count == 0) { Ui.Error("Aucun arrêt avec coordonnées GPS trouvé dans ce fichier."); return; }
            if (reverse)
            {
                imported.Reverse();
                foreach (var s in imported) s.Offset = null; // les minutes de l'aller ne valent pas pour le retour
            }
            if (_stops.Count > 0)
            {
                var answer = System.Windows.MessageBox.Show(this, imported.Count + " arrêt(s) à importer.\n\nOui = remplacer les arrêts actuels\nNon = ajouter à la suite", "Importer des arrêts", MessageBoxButton.YesNoCancel, MessageBoxImage.Question);
                if (answer == MessageBoxResult.Cancel) return;
                if (answer == MessageBoxResult.Yes) _stops.Clear();
            }
            foreach (var s in imported) _stops.Add(s);
            _routeStatus.Text = imported.Count + " arrêt(s) importé(s). Utilisez « Recalculer le tracé » pour le nouveau parcours.";
            Refresh();
        }

        private static List<StopRow> ParseStops(string[] lines)
        {
            var result = new List<StopRow>();
            var rows = lines.Select(l => l.Trim('\uFEFF')).Where(l => l.Trim().Length > 0).ToList();
            if (rows.Count == 0) return result;
            var separator = rows[0].IndexOf(';') >= 0 ? ';' : (rows[0].IndexOf('\t') >= 0 ? '\t' : ',');
            int iCity = 1, iLabel = 2, iLat = 3, iLng = 4, iMin = 5;
            var first = CsvSplit(rows[0], separator);
            var hasHeader = !first.Any(c => { double d; return TryNum(c, out d) && c.IndexOf('.') >= 0; });
            if (hasHeader)
            {
                Func<string[], int, int> find = (names, fallback) =>
                {
                    for (var i = 0; i < first.Count; i++) { var h = first[i].ToLowerInvariant(); if (names.Any(n => h == n)) return i; }
                    return fallback;
                };
                iCity = find(new[] { "ville", "commune", "city" }, -1);
                iLabel = find(new[] { "arret", "arrêt", "nom", "label", "name" }, 2);
                iLat = find(new[] { "latitude", "lat" }, 3);
                iLng = find(new[] { "longitude", "lng", "lon", "long" }, 4);
                iMin = find(new[] { "minutes", "min", "offset" }, -1);
                rows.RemoveAt(0);
            }
            foreach (var row in rows)
            {
                var c = CsvSplit(row, separator);
                double lat, lng;
                if (iLat >= c.Count || iLng >= c.Count || !TryNum(c[iLat], out lat) || !TryNum(c[iLng], out lng)) continue;
                if (Math.Abs(lat) > 90 || Math.Abs(lng) > 180) continue;
                double minutes;
                result.Add(new StopRow
                {
                    City = iCity >= 0 && iCity < c.Count ? c[iCity] : string.Empty,
                    Label = iLabel >= 0 && iLabel < c.Count ? c[iLabel] : string.Empty,
                    Lat = Math.Round(lat, 6),
                    Lng = Math.Round(lng, 6),
                    Offset = iMin >= 0 && iMin < c.Count && TryNum(c[iMin], out minutes) ? (int?)(int)Math.Round(minutes) : null
                });
            }
            return result;
        }

        private static string SafeFileName(string name)
        {
            foreach (var c in System.IO.Path.GetInvalidFileNameChars()) name = name.Replace(c, '_');
            return name.Length > 80 ? name.Substring(0, 80) : name;
        }

        // Tailles des segments ajoutés au tracé (un clic simple = 1 point, un maj+clic = tout le trajet routier) pour l'annulation.
        private readonly List<int> _segments = new List<int>();

        private void UndoPath()
        {
            if (_path.Count == 0) return;
            var count = _segments.Count > 0 ? Math.Min(_segments[_segments.Count - 1], _path.Count) : 1;
            if (_segments.Count > 0) _segments.RemoveAt(_segments.Count - 1);
            _path.RemoveRange(_path.Count - count, count);
            Refresh();
        }

        private void AddPathPoints(IEnumerable<Point> points)
        {
            var added = 0;
            foreach (var point in points) { _path.Add(point); added++; }
            _segments.Add(added);
        }

        private void OnMapClicked(double lat, double lng)
        {
            if (_viaFrom >= 0) { ApplyReroute(lat, lng); return; }
            if (IsMoving) { EndMove(); return; }
            var target = new Point(Math.Round(lat, 6), Math.Round(lng, 6));
            if (_modePath.IsChecked == true)
            {
                // Tracé manuel : certaines lignes empruntent des sites propres absents des cartes routières.
                AddPathPoints(new[] { target });
            }
            else
            {
                var stop = new StopRow { City = string.Empty, Label = "Arrêt " + (_stops.Count + 1), Lat = target.X, Lng = target.Y };
                _stops.Add(stop);
                _grid.SelectedIndex = _stops.Count - 1;
                _grid.ScrollIntoView(_grid.SelectedItem);
                OfferMerge(stop);
            }
            Refresh();
        }

        private const double MergeRadiusMeters = 80;

        private static double Meters(double lat1, double lng1, double lat2, double lng2)
        {
            var dy = (lat2 - lat1) * 111320.0;
            var dx = (lng2 - lng1) * 111320.0 * Math.Cos((lat1 + lat2) / 2 * Math.PI / 180);
            return Math.Sqrt(dx * dx + dy * dy);
        }

        private static bool SamePlace(StopRow a, StopRow b)
        {
            return string.Equals((a.Label ?? string.Empty).Trim(), (b.Label ?? string.Empty).Trim(), StringComparison.OrdinalIgnoreCase)
                && string.Equals((a.City ?? string.Empty).Trim(), (b.City ?? string.Empty).Trim(), StringComparison.OrdinalIgnoreCase)
                && Meters(a.Lat, a.Lng, b.Lat, b.Lng) < 1;
        }

        // Arrêt le plus proche d'une autre ligne (dans le rayon) et liste des lignes qui le desservent.
        private MergeSuggestion SuggestFor(StopRow stop)
        {
            if (_others == null) return null;
            StopRow nearest = null;
            var best = double.MaxValue;
            foreach (var other in _others)
            {
                foreach (var row in other.Rows)
                {
                    var distance = Meters(stop.Lat, stop.Lng, row.Lat, row.Lng);
                    if (distance <= MergeRadiusMeters && distance < best) { best = distance; nearest = row; }
                }
            }
            if (nearest == null) return null;
            var suggestion = new MergeSuggestion { Stop = stop, Target = nearest, Meters = best, Identical = SamePlace(stop, nearest) };
            foreach (var other in _others)
            {
                if (suggestion.Lines.Contains(other.Name)) continue;
                if (other.Rows.Any(row => Meters(nearest.Lat, nearest.Lng, row.Lat, row.Lng) <= MergeRadiusMeters)) suggestion.Lines.Add(other.Name);
            }
            return suggestion;
        }

        private void OfferMerge(StopRow stop)
        {
            var suggestion = SuggestFor(stop);
            if (suggestion == null || suggestion.Identical) return;
            var text = "L'arrêt est à " + Math.Round(suggestion.Meters) + " m de « " + suggestion.Target.Label + " » (" + string.Join(", ", suggestion.Lines.ToArray()) + ").\nFusionner en un arrêt commun (même nom, même position) ?";
            if (Ui.Confirm(text)) Merge(suggestion);
        }

        // Le tracé est corrigé pour passer exactement par l'arrêt commun.
        private void Merge(MergeSuggestion suggestion)
        {
            var stop = suggestion.Stop;
            var index = _stops.IndexOf(stop);
            stop.City = suggestion.Target.City;
            stop.Label = suggestion.Target.Label;
            stop.Lat = suggestion.Target.Lat;
            stop.Lng = suggestion.Target.Lng;
            if (index >= 0) { _stops[index] = new StopRow { City = stop.City, Label = stop.Label, Lat = stop.Lat, Lng = stop.Lng }; }
            InsertIntoPath(new Point(suggestion.Target.Lat, suggestion.Target.Lng));
        }

        private void InsertIntoPath(Point point)
        {
            if (_path.Count < 2) return;
            var bestIndex = -1;
            var bestDistance = double.MaxValue;
            for (var i = 0; i + 1 < _path.Count; i++)
            {
                var a = _path[i]; var b = _path[i + 1];
                var dx = b.X - a.X; var dy = b.Y - a.Y;
                var length2 = dx * dx + dy * dy;
                var t = length2 < 1e-18 ? 0 : Math.Max(0, Math.Min(1, ((point.X - a.X) * dx + (point.Y - a.Y) * dy) / length2));
                var distance = Meters(point.X, point.Y, a.X + t * dx, a.Y + t * dy);
                if (distance < bestDistance) { bestDistance = distance; bestIndex = i; }
            }
            if (bestIndex < 0 || bestDistance > MergeRadiusMeters * 2) return;
            if (_path.Any(p => Meters(p.X, p.Y, point.X, point.Y) < 0.5)) return;
            _path.Insert(bestIndex + 1, point);
            _segments.Clear();
        }

        private void ReviewMerges()
        {
            _grid.CommitEdit(DataGridEditingUnit.Row, true);
            var suggestions = _stops.Select(SuggestFor).Where(s => s != null && !s.Identical).ToList();
            if (suggestions.Count == 0) { MessageBox.Show(this, "Aucun arrêt de cet itinéraire n'est proche d'un arrêt d'une autre ligne (" + MergeRadiusMeters + " m) sans être déjà commun.", "Correspondances"); return; }
            var dialog = new MergeDialog(this, suggestions);
            if (dialog.ShowDialog() != true) return;
            foreach (var suggestion in dialog.Selected) Merge(suggestion);
            Refresh();
        }

        private static string Coord(Point point)
        {
            return point.X.ToString("0.000000", CultureInfo.InvariantCulture) + "," + point.Y.ToString("0.000000", CultureInfo.InvariantCulture);
        }

        private void SearchPlace()
        {
            var dialog = new GeocodeDialog(this);
            if (dialog.ShowDialog() != true) return;
            var parts = dialog.Label.Split(',');
            var placed = new StopRow { City = string.Empty, Label = parts[0].Trim(), Lat = Math.Round(dialog.Lat, 6), Lng = Math.Round(dialog.Lng, 6) };
            _stops.Add(placed);
            _map.SetView(dialog.Lat, dialog.Lng, 15);
            OfferMerge(placed);
            Refresh();
        }

        private void RemoveSelected()
        {
            var stop = _grid.SelectedItem as StopRow;
            if (stop == null) return;
            _stops.Remove(stop);
            Refresh();
        }

        private void Move(int delta)
        {
            var index = _grid.SelectedIndex;
            var target = index + delta;
            if (index < 0 || target < 0 || target >= _stops.Count) return;
            _stops.Move(index, target);
            _grid.SelectedIndex = target;
            Refresh();
        }

        private void Accept()
        {
            _grid.CommitEdit(DataGridEditingUnit.Row, true);
            if (_stops.Any(s => string.IsNullOrWhiteSpace(s.Label))) { Ui.Error("Chaque arrêt doit avoir un nom."); return; }
            DialogResult = true;
        }
    }

    // Courses d'un service : une ligne + un sens (aller, retour, haut-le-pied) + heure de départ facultative.
    public sealed class CoursesDialog : Window
    {
        private readonly ObservableCollection<CourseRow> _courses;
        private readonly DataGrid _grid = new DataGrid { AutoGenerateColumns = false, CanUserAddRows = false, CanUserSortColumns = false, HeadersVisibility = DataGridHeadersVisibility.Column, SelectionMode = DataGridSelectionMode.Single };
        private readonly List<KeyValuePair<string, string>> _lines;

        public List<CourseRow> Courses { get { return _courses.ToList(); } }

        public CoursesDialog(Window owner, List<KeyValuePair<string, string>> lines, List<CourseRow> courses)
        {
            Owner = owner;
            Title = "Courses du service";
            Width = 640; Height = 520;
            WindowStartupLocation = WindowStartupLocation.CenterOwner;
            _lines = lines;
            _courses = new ObservableCollection<CourseRow>(courses);

            var directions = new List<KeyValuePair<string, string>>
            {
                new KeyValuePair<string, string>("ALLER", "Aller (destination 1 → 2)"),
                new KeyValuePair<string, string>("RETOUR", "Retour (destination 2 → 1)"),
                new KeyValuePair<string, string>("HLP", "Haut-le-pied (HLP)"),
            };
            _grid.ItemsSource = _courses;
            _grid.Columns.Add(new DataGridComboBoxColumn { Header = "Ligne", ItemsSource = _lines, SelectedValueBinding = new Binding("LineId"), SelectedValuePath = "Key", DisplayMemberPath = "Value", Width = 200 });
            _grid.Columns.Add(new DataGridComboBoxColumn { Header = "Sens", ItemsSource = directions, SelectedValueBinding = new Binding("Direction"), SelectedValuePath = "Key", DisplayMemberPath = "Value", Width = 190 });
            _grid.Columns.Add(new DataGridTextColumn { Header = "Départ (HH:mm)", Binding = new Binding("DepartureTime"), Width = 110 });

            var root = new DockPanel { Margin = new Thickness(12) };
            var tools = new WrapPanel { Margin = new Thickness(0, 0, 0, 8) };
            tools.Children.Add(Ui.Button("+ Aller", (s, e) => Add("ALLER")));
            tools.Children.Add(Ui.Button("+ Retour", (s, e) => Add("RETOUR")));
            tools.Children.Add(Ui.Button("+ Aller-retour", (s, e) => { Add("ALLER"); Add("RETOUR"); }));
            tools.Children.Add(Ui.Button("+ HLP", (s, e) => Add("HLP")));
            tools.Children.Add(Ui.Button("Supprimer", (s, e) => { var row = _grid.SelectedItem as CourseRow; if (row != null) _courses.Remove(row); }));
            tools.Children.Add(Ui.Button("▲", (s, e) => Move(-1)));
            tools.Children.Add(Ui.Button("▼", (s, e) => Move(1)));
            DockPanel.SetDock(tools, Dock.Top);
            root.Children.Add(tools);
            var buttons = new StackPanel { Orientation = Orientation.Horizontal, HorizontalAlignment = HorizontalAlignment.Right, Margin = new Thickness(0, 12, 0, 0) };
            buttons.Children.Add(Ui.Button("Valider", (s, e) => Accept(), true));
            buttons.Children.Add(Ui.Button("Annuler", (s, e) => { DialogResult = false; }));
            DockPanel.SetDock(buttons, Dock.Bottom);
            root.Children.Add(buttons);
            root.Children.Add(_grid);
            Content = root;
        }

        private void Add(string direction)
        {
            var previous = _courses.LastOrDefault(c => !string.IsNullOrEmpty(c.LineId));
            var lineId = previous != null ? previous.LineId : (_lines.Count > 0 ? _lines[0].Key : string.Empty);
            _courses.Add(new CourseRow { LineId = direction == "HLP" ? string.Empty : lineId, Direction = direction, DepartureTime = string.Empty });
        }

        private void Move(int delta)
        {
            var index = _grid.SelectedIndex;
            var target = index + delta;
            if (index < 0 || target < 0 || target >= _courses.Count) return;
            _courses.Move(index, target);
            _grid.SelectedIndex = target;
        }

        private void Accept()
        {
            _grid.CommitEdit(DataGridEditingUnit.Row, true);
            foreach (var course in _courses)
            {
                if (course.Direction != "HLP" && string.IsNullOrEmpty(course.LineId)) { Ui.Error("Choisissez une ligne pour chaque course (sauf HLP)."); return; }
                if (!string.IsNullOrEmpty(course.DepartureTime) && !System.Text.RegularExpressions.Regex.IsMatch(course.DepartureTime.Trim(), @"^\d{2}:\d{2}$")) { Ui.Error("Heure de départ invalide : « " + course.DepartureTime + " » (format HH:mm)."); return; }
            }
            DialogResult = true;
        }
    }

    // Recalage d'un service : course courante, arrêt de départ et conducteur.
    public sealed class RealignDialog : Window
    {
        private readonly object _mission;
        private readonly List<object> _lines;
        private readonly ComboBox _course = new ComboBox { Margin = new Thickness(0, 0, 0, 10) };
        private readonly ComboBox _stop = new ComboBox { Margin = new Thickness(0, 0, 0, 10), DisplayMemberPath = "Value", SelectedValuePath = "Key" };
        private readonly ComboBox _end = new ComboBox { Margin = new Thickness(0, 0, 0, 10), DisplayMemberPath = "Value", SelectedValuePath = "Key" };
        private readonly CheckBox _keep = new CheckBox { Content = "Ne pas changer de course courante (modifier seulement la fin de la course choisie)", Margin = new Thickness(0, 0, 0, 10) };
        private readonly ComboBox _driver = new ComboBox { Margin = new Thickness(0, 0, 0, 10), IsEditable = false };
        private readonly List<int> _indexes = new List<int>();
        private readonly CheckBox _split = new CheckBox { Content = "Couper le service : reprendre avec une autre course après ce terminus provisoire", Margin = new Thickness(0, 4, 0, 10) };
        private readonly ComboBox _resumeLine = new ComboBox { Margin = new Thickness(0, 0, 0, 6), DisplayMemberPath = "Value", SelectedValuePath = "Key" };
        private readonly ComboBox _resumeDirection = new ComboBox { Margin = new Thickness(0, 0, 0, 6), DisplayMemberPath = "Value", SelectedValuePath = "Key" };
        private readonly ComboBox _resumeStop = new ComboBox { Margin = new Thickness(0, 0, 0, 6), DisplayMemberPath = "Value", SelectedValuePath = "Key" };
        private readonly TextBox _resumeTime = new TextBox { Margin = new Thickness(0, 0, 0, 10) };
        private readonly StackPanel _resumePanel = new StackPanel { Visibility = Visibility.Collapsed };

        public bool Split { get { return _split.IsChecked == true; } }
        public bool HadResume { get; private set; }
        public bool ToDepot { get { return _depot.IsChecked == true; } }
        private readonly CheckBox _depot = new CheckBox { Content = "Retour au dépôt (haut-le-pied du terminus vers l'arrêt du dépôt choisi ci-dessous)", Margin = new Thickness(0, 0, 0, 6) };
        public string ResumeLineId { get { return _resumeLine.SelectedValue as string; } }
        public string ResumeDirection { get { return _resumeDirection.SelectedValue as string; } }
        public int ResumeStopIndex { get { return _resumeStop.SelectedValue is int ? (int)_resumeStop.SelectedValue : 0; } }
        public string ResumeTime { get { return (_resumeTime.Text ?? string.Empty).Trim(); } }
        public int CourseIndex { get { return _course.SelectedIndex < 0 ? 0 : _indexes[_course.SelectedIndex]; } }
        public int StopIndex { get { return _stop.SelectedValue is int ? (int)_stop.SelectedValue : 0; } }
        public bool KeepCourse { get { return _keep.IsChecked == true; } }
        public int EndStopIndex { get { return _end.SelectedValue is int ? (int)_end.SelectedValue : -1; } }
        public string Driver { get { return _driver.SelectedItem as string; } }

        public RealignDialog(Window owner, object mission, List<object> lines, List<string> drivers)
        {
            Owner = owner;
            _mission = mission;
            _lines = lines;
            Title = "Recaler le service " + Json.Str(mission, "serviceReference");
            Width = 460; SizeToContent = SizeToContent.Height;
            WindowStartupLocation = WindowStartupLocation.CenterOwner;
            var active = Json.Str(mission, "status") == "ACTIVE";
            var current = (int)(Json.Num(mission, "courseIndex") ?? 0);
            var courses = Json.List(mission, "courses");
            for (var i = 0; i < courses.Count; i++)
            {
                if (active && i < current) continue;
                var direction = Json.Str(courses[i], "direction");
                _indexes.Add(i);
                _course.Items.Add((i + 1) + ". " + (direction == "HLP" ? "Haut-le-pied" : Json.Str(courses[i], "lineName") + (direction == "ALLER" ? " (aller)" : " (retour)")));
            }
            _course.SelectedIndex = Math.Max(0, _indexes.IndexOf(current));
            _course.SelectionChanged += (s, e) => FillStops(0);
            foreach (var d in drivers) _driver.Items.Add(d);
            _driver.SelectedItem = Json.Str(mission, "driverIdentifier");

            var root = new StackPanel { Margin = new Thickness(14) };
            root.Children.Add(new TextBlock { Text = "Les courses déjà effectuées ne sont plus modifiables. Le conducteur reprend à l'arrêt choisi, les arrêts précédents sont ignorés.", TextWrapping = TextWrapping.Wrap, Foreground = Ui.Muted, Margin = new Thickness(0, 0, 0, 10) });
            root.Children.Add(new TextBlock { Text = "Course courante" }); root.Children.Add(_course);
            root.Children.Add(new TextBlock { Text = "Démarrer à l'arrêt" }); root.Children.Add(_stop);
            root.Children.Add(new TextBlock { Text = "Terminer à l'arrêt (écourter la course)" }); root.Children.Add(_end);
            root.Children.Add(_keep);
            root.Children.Add(_split);
            _resumePanel.Children.Add(_depot);
            _resumePanel.Children.Add(new TextBlock { Text = "Ligne de reprise / du dépôt" }); _resumePanel.Children.Add(_resumeLine);
            _resumePanel.Children.Add(new TextBlock { Text = "Sens" }); _resumePanel.Children.Add(_resumeDirection);
            _resumePanel.Children.Add(new TextBlock { Text = "Reprendre à l'arrêt / arrêt du dépôt" }); _resumePanel.Children.Add(_resumeStop);
            _resumePanel.Children.Add(new TextBlock { Text = "Heure de départ (HH:mm, facultatif)" }); _resumePanel.Children.Add(_resumeTime);
            root.Children.Add(_resumePanel);
            _resumeLine.ItemsSource = _lines.Select(l => new KeyValuePair<string, string>(Json.Str(l, "id"), Json.Str(l, "name"))).ToList();
            _resumeDirection.ItemsSource = new List<KeyValuePair<string, string>> { new KeyValuePair<string, string>("ALLER", "Aller"), new KeyValuePair<string, string>("RETOUR", "Retour") };
            _resumeDirection.SelectedValue = "ALLER";
            _split.Checked += (s, e) => { _resumePanel.Visibility = Visibility.Visible; FillResumeStops(); };
            _split.Unchecked += (s, e) => { _resumePanel.Visibility = Visibility.Collapsed; };
            _resumeLine.SelectionChanged += (s, e) => FillResumeStops();
            _resumeDirection.SelectionChanged += (s, e) => FillResumeStops();
            _end.SelectionChanged += (s, e) => { if (_split.IsChecked == true) FillResumeStops(); };            root.Children.Add(new TextBlock { Text = "Conducteur" }); root.Children.Add(_driver);
            var buttons = new StackPanel { Orientation = Orientation.Horizontal, HorizontalAlignment = HorizontalAlignment.Right };
            buttons.Children.Add(Ui.Button("Recaler", (s, e) =>
            {
                if (_course.SelectedIndex < 0) { Ui.Error("Aucune course disponible."); return; }
                if (Split)
                {
                    if (EndStopIndex < 0 && !ToDepot) { Ui.Error("Choisissez le terminus provisoire (« Terminer à l'arrêt »)."); return; }
                    if (string.IsNullOrEmpty(ResumeLineId) || string.IsNullOrEmpty(ResumeDirection)) { Ui.Error("Choisissez la ligne et le sens de reprise."); return; }
                    if (ResumeTime.Length > 0 && !System.Text.RegularExpressions.Regex.IsMatch(ResumeTime, @"^\d{2}:\d{2}$")) { Ui.Error("Heure de reprise invalide (format HH:mm)."); return; }
                }
                DialogResult = true;
            }, true));
            buttons.Children.Add(Ui.Button("Annuler", (s, e) => { DialogResult = false; }));
            root.Children.Add(buttons);
            Content = root;
            FillStops(current == CourseIndex ? (int)(Json.Num(mission, "stopIndex") ?? 0) : 0);
        }

        // Arrêts de la ligne de reprise ; l'arrêt du terminus provisoire est présélectionné s'il existe sur cette ligne.
        private void FillResumeStops()
        {
            var line = _lines.FirstOrDefault(l => Json.Str(l, "id") == ResumeLineId);
            var items = new List<KeyValuePair<int, string>>();
            List<StopRow> stops = null;
            if (line != null && ResumeDirection != null)
            {
                stops = LineData.ReadStops(line, ResumeDirection == "ALLER" ? "outboundStops" : "returnStops");
                for (var i = 0; i < stops.Count; i++) items.Add(new KeyValuePair<int, string>(i, (i + 1) + ". " + (string.IsNullOrEmpty(stops[i].City) ? string.Empty : stops[i].City + " - ") + stops[i].Label));
            }
            _resumeStop.ItemsSource = items;
            var selected = 0;
            var endLabel = _end.SelectedItem is KeyValuePair<int, string> ? ((KeyValuePair<int, string>)_end.SelectedItem).Value : null;
            if (stops != null && endLabel != null && EndStopIndex >= 0)
            {
                var wanted = endLabel.Substring(endLabel.IndexOf(". ", StringComparison.Ordinal) + 2);
                var found = items.FindIndex(i => i.Value.Substring(i.Value.IndexOf(". ", StringComparison.Ordinal) + 2) == wanted);
                if (found >= 0) selected = found;
            }
            _resumeStop.SelectedValue = selected < items.Count ? selected : 0;
        }

        private void FillStops(int selected)
        {
            FillStopsCore(selected);
            LoadResume();
        }

        // Reprise déjà enregistrée juste après la course choisie : la case est cochée et pré-remplie.
        private void LoadResume()
        {
            HadResume = false;
            _split.IsChecked = false;
            if (_course.SelectedIndex < 0) return;
            var courses = Json.List(_mission, "courses");
            var next = CourseIndex + 1 < courses.Count ? courses[CourseIndex + 1] : null;
            if (next == null || (Json.Num(next, "startStopIndex") == null && string.IsNullOrEmpty(Json.Str(next, "depotLineId")))) return;
            HadResume = true;
            _split.IsChecked = true;
            var depotLine = Json.Str(next, "depotLineId");
            _depot.IsChecked = !string.IsNullOrEmpty(depotLine);
            _resumeLine.SelectedValue = string.IsNullOrEmpty(depotLine) ? Json.Str(next, "lineId") : depotLine;
            _resumeDirection.SelectedValue = string.IsNullOrEmpty(depotLine) ? Json.Str(next, "direction") : Json.Str(next, "depotDirection");
            _resumeTime.Text = Json.Str(next, "departureTime") ?? string.Empty;
            FillResumeStops();
            var startAt = string.IsNullOrEmpty(depotLine) ? Json.Num(next, "startStopIndex") : Json.Num(next, "depotStopIndex");
            _resumeStop.SelectedValue = (int)(startAt ?? 0);
        }

        private void FillStopsCore(int selected)
        {
            _stop.ItemsSource = null;
            if (_course.SelectedIndex < 0) return;
            var course = Json.List(_mission, "courses")[CourseIndex];
            var direction = Json.Str(course, "direction");
            var items = new List<KeyValuePair<int, string>>();
            var line = _lines.FirstOrDefault(l => Json.Str(l, "id") == Json.Str(course, "lineId"));
            if (line != null && direction != "HLP")
            {
                var stops = LineData.ReadStops(line, direction == "ALLER" ? "outboundStops" : "returnStops");
                for (var i = 0; i < stops.Count; i++) items.Add(new KeyValuePair<int, string>(i, (i + 1) + ". " + (string.IsNullOrEmpty(stops[i].City) ? string.Empty : stops[i].City + " - ") + stops[i].Label));
            }
            if (items.Count == 0) items.Add(new KeyValuePair<int, string>(0, "Terminus de départ"));
            _stop.ItemsSource = items;
            _stop.SelectedValue = selected < items.Count ? selected : 0;
            var ends = new List<KeyValuePair<int, string>> { new KeyValuePair<int, string>(-1, "Terminus normal") };
            if (line != null && direction != "HLP") ends.AddRange(items);
            _end.ItemsSource = ends;
            var currentEnd = Json.Num(course, "endStopIndex");
            _end.SelectedValue = currentEnd.HasValue && currentEnd.Value < items.Count ? (int)currentEnd.Value : -1;
        }
    }
}
