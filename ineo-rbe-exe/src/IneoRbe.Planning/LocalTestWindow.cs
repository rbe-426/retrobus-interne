using System;
using System.Collections.Generic;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using IneoRbe.Desktop.Services;

namespace IneoRbe.Planning
{
    public sealed class LocalTestWindow : Window
    {
        public LocalTestWindow()
        {
            Title = "T-REX - TEST LOCAL";
            Width = 720; Height = 380;
            WindowStartupLocation = WindowStartupLocation.CenterScreen;
            Background = Brushes.White;
            var config = SaeivStore.Load("demo");
            var lines = new List<object> { Json.Parse(
                "{\"name\":\"DEMO 402\",\"outboundStops\":[{\"city\":\"Ville test\",\"label\":\"Gare\",\"lat\":48,\"lng\":2},{\"city\":\"Ville test\",\"label\":\"Mairie\",\"lat\":48.01,\"lng\":2}],\"returnStops\":[{\"city\":\"Ville test\",\"label\":\"Mairie\",\"lat\":48.01,\"lng\":2},{\"city\":\"Ville test\",\"label\":\"Gare\",\"lat\":48,\"lng\":2}]}") };
            var panel = new StackPanel { Margin = new Thickness(24) };
            panel.Children.Add(Ui.Title("T-REX - TEST LOCAL"));
            panel.Children.Add(Ui.Text("Banc d'essai des annonces, sans connexion ni publication. Les mises à jour automatiques ne sont pas lancées.", 14));
            panel.Children.Add(Ui.Text("Données fictives et sauvegardes séparées : " + SaeivStore.RootDirectory, 12));
            panel.Children.Add(Ui.Text("La ligne de test « DEMO 402 » a deux arrêts dans chaque sens.", 12));
            panel.Children.Add(Ui.Button("Ouvrir les annonces de la ligne de test", (s, e) =>
            {
                new AnnouncementModulesWindow(this, config, lines, () =>
                {
                    try { SaeivStore.Save(config, "demo"); return true; }
                    catch (Exception error) { Ui.Error("Sauvegarde locale impossible : " + error.Message); return false; }
                }).ShowDialog();
            }, true));
            panel.Children.Add(Ui.Button("Fermer", (s, e) => Close()));
            Content = panel;
        }
    }
}
