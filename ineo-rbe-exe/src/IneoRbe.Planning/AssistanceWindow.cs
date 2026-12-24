using System;
using System.Collections.Generic;
using System.IO;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Media.Imaging;

namespace IneoRbe.Planning
{
    public sealed class AssistanceWindow : Window
    {
        private bool _sending;

        public AssistanceWindow(Window owner, string page, string version)
        {
            Owner = owner;
            Title = "Assistance - InéoRBE Gestionnaire";
            Width = 720; Height = 760; MinWidth = 540; MinHeight = 480;
            WindowStartupLocation = WindowStartupLocation.CenterOwner;
            FontFamily = owner.FontFamily;
            var capturedAt = DateTime.UtcNow.ToString("o");
            string screenshot = null;
            BitmapSource preview = null;
            string captureError = null;
            try
            {
                var visual = (FrameworkElement)owner.Content;
                var scale = Math.Min(1, 1600 / Math.Max(visual.ActualWidth, visual.ActualHeight));
                var bitmap = new RenderTargetBitmap(
                    Math.Max(1, Math.Min(1600, (int)Math.Ceiling(visual.ActualWidth * scale))),
                    Math.Max(1, Math.Min(1600, (int)Math.Ceiling(visual.ActualHeight * scale))),
                    96 * scale, 96 * scale, PixelFormats.Pbgra32);
                bitmap.Render(visual);
                bitmap.Freeze();
                var encoder = new PngBitmapEncoder();
                encoder.Frames.Add(BitmapFrame.Create(bitmap));
                using (var stream = new MemoryStream())
                {
                    encoder.Save(stream);
                    if (stream.Length > 2 * 1024 * 1024)
                        throw new InvalidOperationException("La capture dépasse la limite de 2 Mo.");
                    screenshot = "data:image/png;base64," + Convert.ToBase64String(stream.ToArray());
                }
                preview = bitmap;
            }
            catch (Exception error) { captureError = "Capture indisponible : " + error.Message + " Vous pouvez envoyer le texte seul."; }

            var root = new DockPanel { Margin = new Thickness(16) };
            var buttons = new StackPanel { Orientation = Orientation.Horizontal, HorizontalAlignment = HorizontalAlignment.Right, Margin = new Thickness(0, 12, 0, 0) };
            var send = Ui.Button("Envoyer à RétroSupport", null, true);
            var cancel = Ui.Button("Annuler", (s, e) => Close());
            buttons.Children.Add(cancel);
            buttons.Children.Add(send);
            DockPanel.SetDock(buttons, Dock.Bottom);
            root.Children.Add(buttons);
            var form = new StackPanel();
            root.Children.Add(new ScrollViewer { Content = form, VerticalScrollBarVisibility = ScrollBarVisibility.Auto });
            Content = root;
            form.Children.Add(Ui.Title("Signaler un problème ou proposer une modification"));
            form.Children.Add(Ui.Text("Page : " + page + " · Version : " + version));
            form.Children.Add(Ui.Text("Vérifiez la capture avant l'envoi : elle peut contenir des informations personnelles. Rien n'est envoyé avant votre confirmation.", 12, false, Ui.Muted));
            var include = new CheckBox { Content = "Joindre la capture de la page", IsChecked = screenshot != null, IsEnabled = screenshot != null, Margin = new Thickness(0, 12, 0, 8) };
            form.Children.Add(include);
            if (preview != null)
            {
                var image = new Image { Source = preview, MaxHeight = 250, Stretch = Stretch.Uniform };
                form.Children.Add(image);
                include.Unchecked += (s, e) => image.Visibility = Visibility.Collapsed;
                include.Checked += (s, e) => image.Visibility = Visibility.Visible;
            }
            if (captureError != null) form.Children.Add(Ui.Text(captureError, 12, false, Ui.Red));
            form.Children.Add(Ui.Text("Type de demande"));
            var type = new ComboBox { ItemsSource = new[] { "Signaler un bug", "Suggérer une modification", "Autre demande" }, SelectedIndex = 0, Margin = new Thickness(0, 4, 0, 8) };
            form.Children.Add(type);
            form.Children.Add(Ui.Text("Titre (obligatoire)"));
            var title = new TextBox { MaxLength = 200, Margin = new Thickness(0, 4, 0, 8) };
            form.Children.Add(title);
            form.Children.Add(Ui.Text("Description du problème ou modification souhaitée (obligatoire)"));
            var description = new TextBox { AcceptsReturn = true, TextWrapping = TextWrapping.Wrap, Height = 100, MaxLength = 10000, VerticalScrollBarVisibility = ScrollBarVisibility.Auto, Margin = new Thickness(0, 4, 0, 8) };
            form.Children.Add(description);
            form.Children.Add(Ui.Text("Commentaire complémentaire"));
            var comment = new TextBox { AcceptsReturn = true, TextWrapping = TextWrapping.Wrap, Height = 65, MaxLength = 4000, VerticalScrollBarVisibility = ScrollBarVisibility.Auto };
            form.Children.Add(comment);
            var status = Ui.Text("", 12, false, Ui.Red);
            form.Children.Add(status);
            Closing += (s, e) => { if (_sending) e.Cancel = true; };
            send.Click += (s, e) =>
            {
                if (_sending) return;
                if (string.IsNullOrWhiteSpace(title.Text) || string.IsNullOrWhiteSpace(description.Text))
                {
                    status.Text = "Veuillez renseigner le titre et la description.";
                    return;
                }
                var details = new Dictionary<string, object>
                {
                    { "source", "INEO_RBE_GESTIONNAIRE" },
                    { "type", new[] { "bug", "feature", "other" }[type.SelectedIndex] },
                    { "page", page }, { "version", version }, { "capturedAt", capturedAt },
                    { "comment", comment.Text.Trim() },
                    { "screenshot", include.IsChecked == true ? screenshot : null }
                };
                var body = new Dictionary<string, object>
                {
                    { "title", title.Text.Trim() }, { "description", description.Text.Trim() },
                    { "category", "INEO_RBE_GESTIONNAIRE" }, { "priority", "NORMAL" }, { "details", details }
                };
                _sending = true;
                send.IsEnabled = cancel.IsEnabled = form.IsEnabled = false;
                status.Text = "Envoi en cours...";
                Ui.Run(Dispatcher, () =>
                {
                    var result = Api.Post("/retro-requests", body);
                    var id = Json.Str(Json.Get(result, "request"), "id");
                    if (string.IsNullOrEmpty(id)) throw new InvalidOperationException("Le serveur n'a pas confirmé la création du ticket.");
                    return id;
                }, id =>
                {
                    _sending = false;
                    Ui.Error("Ticket " + id + " envoyé. Retrouvez-le dans URBEX > RétroSupport > InéoRBE Gestionnaire.");
                    DialogResult = true;
                }, error =>
                {
                    _sending = false;
                    send.IsEnabled = cancel.IsEnabled = form.IsEnabled = true;
                    status.Text = "Envoi non confirmé : " + error + " Votre saisie est conservée. Vérifiez RétroSupport avant de réessayer.";
                });
            };
        }
    }
}
