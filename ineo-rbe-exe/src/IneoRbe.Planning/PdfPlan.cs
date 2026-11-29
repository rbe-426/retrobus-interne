using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Text;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media.Imaging;

namespace IneoRbe.Planning
{
    // Choix du plan à exporter : orientation de la page, zoom, secteur (glisser = déplacer, molette = zoom) et noms d'arrêts ; l'export reprend exactement le cadre affiché.
    public sealed class PlanExportDialog : Window
    {
        private readonly MapControl _view = new MapControl { Width = 760, Height = 537, SideBySide = false };
        private readonly ComboBox _orientation = new ComboBox { Width = 140, Margin = new Thickness(0, 0, 14, 0) };
        private readonly ComboBox _labels = new ComboBox { Width = 140, Margin = new Thickness(0, 0, 14, 0) };

        public byte[] Jpeg { get; private set; }
        public int ImageWidth { get; private set; }
        public int ImageHeight { get; private set; }
        public bool Portrait { get { return _orientation.SelectedIndex == 1; } }

        public PlanExportDialog(Window owner, MapControl source)
        {
            Owner = owner;
            Title = "Exporter le plan";
            SizeToContent = SizeToContent.WidthAndHeight;
            WindowStartupLocation = WindowStartupLocation.CenterOwner;
            _view.Markers = source.Markers;
            _view.Lines = source.Lines;
            _view.Satellite = source.Satellite;
            _view.SideBySide = source.SideBySide;
            _view.LabelMode = source.LabelMode;
            _orientation.Items.Add("Paysage"); _orientation.Items.Add("Portrait");
            _labels.Items.Add("Noms normaux"); _labels.Items.Add("Noms atténués"); _labels.Items.Add("Noms masqués");
            _orientation.SelectedIndex = 0;
            _labels.SelectedIndex = Math.Max(0, Math.Min(2, source.LabelMode));

            var bar = new WrapPanel { Margin = new Thickness(0, 0, 0, 8) };
            bar.Children.Add(Ui.Text("Orientation ", 12, true)); bar.Children.Add(_orientation);
            bar.Children.Add(Ui.Text("Noms des arrêts ", 12, true)); bar.Children.Add(_labels);
            bar.Children.Add(Ui.Button("Zoom −", (s, e) => _view.ZoomBy(-1)));
            bar.Children.Add(Ui.Button("Zoom +", (s, e) => _view.ZoomBy(1)));
            var buttons = new StackPanel { Orientation = Orientation.Horizontal, HorizontalAlignment = HorizontalAlignment.Right, Margin = new Thickness(0, 10, 0, 0) };
            buttons.Children.Add(Ui.Button("Exporter ce cadre", (s, e) => Accept(), true));
            buttons.Children.Add(Ui.Button("Annuler", (s, e) => { DialogResult = false; }));
            var root = new StackPanel { Margin = new Thickness(12) };
            root.Children.Add(bar);
            root.Children.Add(Ui.Text("Glissez la carte pour choisir le secteur, molette ou boutons pour le zoom : seul ce cadre sera exporté.", 11, false, Ui.Muted));
            root.Children.Add(new Border { BorderBrush = System.Windows.Media.Brushes.Gray, BorderThickness = new Thickness(1), HorizontalAlignment = HorizontalAlignment.Left, Margin = new Thickness(0, 6, 0, 0), Child = _view });
            root.Children.Add(buttons);
            Content = root;

            _orientation.SelectionChanged += (s, e) =>
            {
                var lat = _view.CenterLat; var lng = _view.CenterLng; var zoom = _view.Zoom;
                _view.Width = Portrait ? 430 : 760; _view.Height = Portrait ? 608 : 537;
                _view.SetView(lat, lng, zoom);
            };
            _labels.SelectionChanged += (s, e) => { _view.LabelMode = _labels.SelectedIndex; _view.Render(); };
            Loaded += (s, e) => _view.SetView(source.CenterLat, source.CenterLng, source.Zoom);
        }

        private int _waits;

        private void Accept()
        {
            _view.Render();
            if (_view.TilesMissing && _waits < 40)
            {
                // Les tuiles arrivent du serveur : on attend qu'elles soient affichées avant de figer l'image.
                _waits++;
                Title = "Exporter le plan – chargement de la carte…";
                var timer = new System.Windows.Threading.DispatcherTimer { Interval = TimeSpan.FromMilliseconds(500) };
                timer.Tick += (s, e) => { timer.Stop(); Accept(); };
                timer.Start();
                return;
            }
            _waits = 0;
            Title = "Exporter le plan";
            var encoder = new JpegBitmapEncoder { QualityLevel = 92 };
            encoder.Frames.Add(BitmapFrame.Create(_view.Snapshot()));
            using (var memory = new MemoryStream()) { encoder.Save(memory); Jpeg = memory.ToArray(); }
            ImageWidth = (int)_view.ActualWidth; ImageHeight = (int)_view.ActualHeight;
            DialogResult = true;
        }
    }

    // Générateur PDF minimal (A4 paysage) : une page avec l'image de la carte, puis la liste des arrêts.
    public static class PdfPlan
    {

        public static byte[] Build(string title, byte[] jpeg, int imageWidth, int imageHeight, List<string> stops, string credit, bool portrait = false)
        {
            var PageWidth = portrait ? 595.0 : 842.0; var PageHeight = portrait ? 842.0 : 595.0;
            var maxW = PageWidth - 60; var maxH = PageHeight - 110;
            var scale = Math.Min(maxW / imageWidth, maxH / imageHeight);
            var w = imageWidth * scale; var h = imageHeight * scale;
            var x = (PageWidth - w) / 2; var y = 40;

            var maxTitle = portrait ? 62 : 95;
            var page1 = new StringBuilder();
            page1.Append("BT /F1 12 Tf 30 " + Num(PageHeight - 40) + " Td (" + Escape(Fit(title, maxTitle)) + ") Tj ET\n");
            page1.Append("q " + Num(w) + " 0 0 " + Num(h) + " " + Num(x) + " " + Num(y) + " cm /Im1 Do Q\n");
            page1.Append("BT /F1 8 Tf 30 24 Td (" + Escape(credit) + ") Tj ET\n");

            var page2 = new StringBuilder();
            page2.Append("BT /F1 12 Tf 30 " + Num(PageHeight - 40) + " Td (" + Escape(Fit("Arrêts - " + title, maxTitle)) + ") Tj ET\n");
            const int perColumn = 36;
            for (var i = 0; i < stops.Count && i < perColumn * 2; i++)
            {
                var column = i / perColumn; var row = i % perColumn;
                page2.Append("BT /F1 10 Tf " + Num(30 + column * 400) + " " + Num(PageHeight - 70 - row * 13.5) + " Td (" + Escape(stops[i]) + ") Tj ET\n");
            }

            var objects = new List<byte[]>();
            objects.Add(Ascii("<< /Type /Catalog /Pages 2 0 R >>"));
            objects.Add(Ascii("<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>"));
            objects.Add(Ascii("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + Num(PageWidth) + " " + Num(PageHeight) + "] /Resources << /Font << /F1 5 0 R >> /XObject << /Im1 6 0 R >> >> /Contents 7 0 R >>"));
            objects.Add(Ascii("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + Num(PageWidth) + " " + Num(PageHeight) + "] /Resources << /Font << /F1 5 0 R >> >> /Contents 8 0 R >>"));
            objects.Add(Ascii("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"));
            objects.Add(Concat(Ascii("<< /Type /XObject /Subtype /Image /Width " + imageWidth + " /Height " + imageHeight + " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " + jpeg.Length + " >>\nstream\n"), jpeg, Ascii("\nendstream")));
            objects.Add(ContentStream(page1.ToString()));
            objects.Add(ContentStream(page2.ToString()));

            using (var output = new MemoryStream())
            {
                Write(output, Ascii("%PDF-1.4\n"));
                var offsets = new List<long>();
                for (var i = 0; i < objects.Count; i++)
                {
                    offsets.Add(output.Position);
                    Write(output, Ascii((i + 1) + " 0 obj\n"));
                    Write(output, objects[i]);
                    Write(output, Ascii("\nendobj\n"));
                }
                var xref = output.Position;
                Write(output, Ascii("xref\n0 " + (objects.Count + 1) + "\n0000000000 65535 f \n"));
                foreach (var offset in offsets) Write(output, Ascii(offset.ToString("0000000000", CultureInfo.InvariantCulture) + " 00000 n \n"));
                Write(output, Ascii("trailer\n<< /Size " + (objects.Count + 1) + " /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF\n"));
                return output.ToArray();
            }
        }

        private static byte[] ContentStream(string content)
        {
            var bytes = Encoding.GetEncoding(1252).GetBytes(content);
            return Concat(Ascii("<< /Length " + bytes.Length + " >>\nstream\n"), bytes, Ascii("endstream"));
        }

        private static string Escape(string text)
        {
            text = (text ?? string.Empty).Replace("→", ">").Replace("←", "<").Replace("–", "-");
            return text.Replace("\\", "\\\\").Replace("(", "\\(").Replace(")", "\\)").Replace("\r", " ").Replace("\n", " ");
        }

        private static string Fit(string text, int max)
        {
            return text.Length <= max ? text : text.Substring(0, max - 1) + "…";
        }

        private static string Num(double value) { return value.ToString("0.##", CultureInfo.InvariantCulture); }
        private static byte[] Ascii(string text) { return Encoding.ASCII.GetBytes(text); }
        private static void Write(Stream stream, byte[] bytes) { stream.Write(bytes, 0, bytes.Length); }

        private static byte[] Concat(params byte[][] parts)
        {
            using (var memory = new MemoryStream())
            {
                foreach (var part in parts) Write(memory, part);
                return memory.ToArray();
            }
        }
    }
}
