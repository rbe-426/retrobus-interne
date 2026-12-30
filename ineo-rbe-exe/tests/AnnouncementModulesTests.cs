using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using System.Reflection;
using System.Runtime.Serialization.Json;
using IneoRbe.Desktop.Services;

public static class AnnouncementModulesTests
{
    private static void Check(bool ok, string message) { if (!ok) throw new Exception(message); }
    private static object Field(object item, string name) { return item.GetType().GetField(name, BindingFlags.Instance | BindingFlags.NonPublic | BindingFlags.Public).GetValue(item); }
    private static List<object> Queue(AnnouncementEngine engine)
    {
        var result = new List<object>();
        foreach (var item in (IEnumerable)Field(engine, "_queue")) result.Add(item);
        return result;
    }

    [STAThread]
    public static int Main()
    {
        var config = new SaeivConfig();
        Check(!config.AnnouncementModules.Enabled, "Old profiles must keep legacy playback");
        var modules = config.AnnouncementModules;
        var stop = new StopAnnouncement {
            Line = "402", City = "Ville", Label = "Gare", Lat = 48, Lng = 2,
            LineText = "quatre cent deux", StopText = "Gare centrale", DirectionText = "Centre-ville",
            Before = modules.Before.Copy(), Arrival = modules.Arrival.Copy()
        };
        modules.Stops.Add(stop);
        modules.Traffic.Add(new LineTraffic { Line = "402", Text = "Travaux" });
        Check(modules.Sequence(stop, false) == modules.Before, "Inherited template");
        stop.Custom = true;
        stop.Before.Blocks[0].Text = "Arrêt suivant";
        Check(modules.Before.Blocks[0].Text == "Prochain arrêt", "Copies must be independent");
        Check(modules.Sequence(stop, false) == stop.Before, "Custom template");
        stop.Custom = false;
        Check(modules.Find("402", "Ville", "Gare", 48.000001, 2) == stop, "Coordinate roundtrip tolerance");
        Check(modules.Find("403", "Ville", "Gare", 48, 2) == null, "No cross-line collision");
        Check(modules.Find("402", "Autre ville", "Gare", 48, 2) == null, "No same-name city collision");
        Check(modules.Text(new AnnouncementBlock { Kind = "TRAFFIC" }, stop) == "Travaux", "Line traffic");
        modules.Enabled = true;
        modules.Before.Blocks[0].Rate = 85; modules.Before.Blocks[0].Pitch = -3;
        modules.Arrival.Enabled = true; modules.Arrival.DistanceMeters = 30;
        modules.Arrival.Blocks.Add(new AnnouncementBlock { Kind = "LINE" });
        using (var stream = new MemoryStream())
        {
            var serializer = new DataContractJsonSerializer(typeof(SaeivConfig));
            serializer.WriteObject(stream, config); stream.Position = 0;
            config = (SaeivConfig)serializer.ReadObject(stream);
        }
        Check(config.AnnouncementModules.Before.Blocks[0].Pitch == -3, "Pitch persisted");
        using (var engine = new AnnouncementEngine(config))
        {
            // Keep playback queued: tests never invoke an installed voice or sound device.
            engine.GetType().GetField("_playing", BindingFlags.Instance | BindingFlags.NonPublic).SetValue(engine, true);
            var route = new ActiveRoute { Key = "course-1", Line = "402", Destination = "Centre-ville", Stops = new List<ConsoleStop> {
                new ConsoleStop { City = "Ville", Label = "Gare", Lat = 48, Lng = 2 }
            } };
            engine.PushServicePosition(48.001, 2, route);
            var queue = Queue(engine);
            Check(queue.Count == 3, "Before event must queue three separate blocks");
            Check((string)Field(queue[0], "Path") == "tts:Prochain arrêt", "Fixed text first");
            Check(((TtsNorm)Field(queue[0], "Norm")).Rate == 85 && ((TtsNorm)Field(queue[0], "Norm")).Pitch == -3, "Per-block voice settings");
            Check((int)Field(queue[1], "PauseMs") == 300, "Pause remains separate");
            Check((string)Field(queue[2], "Path") == "tts:Gare centrale", "Manual stop value");
            engine.PushServicePosition(48.001, 2, route);
            Check(Queue(engine).Count == 3, "Repeated GPS must not repeat before event");
            engine.PushServicePosition(48, 2, route);
            Check(Queue(engine).Count == 4, "Arrival event");
            Check((string)Field(Queue(engine)[3], "Path") == "tts:quatre cent deux", "Manual line value");
            engine.PushServicePosition(48, 2, route);
            Check(Queue(engine).Count == 4, "Arrival must not repeat");
            route.Key = "course-2";
            route.Stops.Insert(0, new ConsoleStop { City = "Ville", Label = "Arret manque", Lat = 47, Lng = 2 });
            engine.PushServicePosition(48, 2, route);
            Check(Queue(engine).Count == 8, "Resume at reached stop after skipped stop");
            config.AnnouncementModules.Before.DistanceMeters = 0;
            route.Key = "course-3";
            route.Stops.RemoveAt(0);
            engine.PushServicePosition(48.01, 2, route);
            Check(Queue(engine).Count == 11, "Zero before radius means immediate announcement");
            config.Announcements.Add(new Announcement { Id = "missing-audio", SoundFile = "missing-module-test.wav" });
            config.AnnouncementModules.Before.Blocks.Add(new AnnouncementBlock { Kind = "EXISTING", AnnouncementId = "missing-audio" });
            route.Key = "course-4";
            engine.PushServicePosition(48.01, 2, route);
            Check(Queue(engine).Count == 14, "Missing audio must never enqueue a null or invalid path");
            engine.Stop();
            Check(Queue(engine).Count == 0, "Stop clears queue even without GPS source");
        }
        Console.WriteLine("PASS: inheritance, independent copies, manual variables, persistence, ordered playback, pitch/rate, GPS once-only triggers and cancellation.");
        var directional = new SaeivConfig();
        directional.AnnouncementModules.Enabled = true;
        foreach (var direction in new[] { "ALLER", "RETOUR" })
        {
            directional.AnnouncementModules.Lines.Add(new LineAnnouncements {
                Line = "402", Direction = direction, LineText = "402", Destination = direction,
                Before = new AnnouncementSequence { Enabled = true, Blocks = new List<AnnouncementBlock> { new AnnouncementBlock { Kind = "DIRECTION" } } },
                Arrival = new AnnouncementSequence { Enabled = true, DistanceMeters = 30 },
                Intro = new AnnouncementSequence { Enabled = true, Blocks = new List<AnnouncementBlock> { new AnnouncementBlock { Text = "Ligne" } } },
                Welcome = new AnnouncementSequence { Enabled = true, Blocks = new List<AnnouncementBlock> { new AnnouncementBlock { Text = "Bienvenue" } } },
                Terminus = new AnnouncementSequence { Enabled = true, Blocks = new List<AnnouncementBlock> { new AnnouncementBlock { Text = "Terminus" } } }
            });
            directional.AnnouncementModules.Stops.Add(new StopAnnouncement {
                Line = "402", Direction = direction, City = "Ville", Label = "Gare", Lat = 48, Lng = 2, StopText = "Gare",
                Before = new AnnouncementSequence(), Arrival = new AnnouncementSequence()
            });
        }
        using (var engine = new AnnouncementEngine(directional))
        {
            engine.GetType().GetField("_playing", BindingFlags.Instance | BindingFlags.NonPublic).SetValue(engine, true);
            foreach (var direction in new[] { "ALLER", "RETOUR" })
            {
                var route = new ActiveRoute { Key = direction, Line = "402", Direction = direction, Stops = new List<ConsoleStop> {
                    new ConsoleStop { City = "Ville", Label = "Gare", Lat = 48, Lng = 2 }
                } };
                var count = Queue(engine).Count;
                engine.PushServicePosition(48, 2, route);
                var queue = Queue(engine);
                Check(queue.Count == count + 4, "Intro, before, welcome and terminus without inserted pause");
                Check((string)Field(queue[count + 1], "Path") == "tts:" + direction, "Correct direction template");
                Check((string)Field(queue[count + 2], "Path") == "tts:Bienvenue", "Welcome follows arrival");
                engine.PushServicePosition(48, 2, route);
                Check(Queue(engine).Count == count + 4, "No repeat at terminus");
            }
        }
        Console.WriteLine("PASS: independent direction templates, ordered welcome and terminus, no implicit pauses.");
        return 0;
    }
}
