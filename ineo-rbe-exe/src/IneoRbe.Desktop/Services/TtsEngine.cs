using System;
using System.Collections.Generic;
using System.Reflection;
using System.Threading;

namespace IneoRbe.Desktop.Services
{
    // Voix embarquée par liaison tardive COM : SAPI4 (Speech.VoiceText, voix du panneau « Parole ») ou SAPI5 (SAPI.SpVoice).
    // Chaque lecture s'exécute sur un thread STA dédié ; aucun type COM n'est référencé à la compilation.
    public static class TtsEngine
    {
        private static int _generation;

        public static bool IsAvailable(string engine)
        {
            return Type.GetTypeFromProgID(ProgIdOf(engine)) != null;
        }

        // Entrée de liste « Claire TICE / SAPI4 » : moteur SAPI4, voix par défaut du système (SAPI4 ne permet pas de choisir par nom).
        public const string ClaireTice = "Claire TICE / SAPI4";
        public const string Sapi4Voice = "Claire (French) SAPI4 22kHz";
        private static Guid _sapi4Mode = Guid.Empty;

        // Mode SAPI4 « Claire (French) SAPI4 22kHz » d'Infovox Desktop (mémorisé une fois trouvé).
        private static Guid Sapi4Claire()
        {
            if (_sapi4Mode == Guid.Empty) _sapi4Mode = Sapi4.FindMode("Claire", "SAPI4");
            return _sapi4Mode;
        }

        private static bool IsSapi5(string engine)
        {
            return string.Equals(engine, "SAPI5", StringComparison.OrdinalIgnoreCase) || string.Equals(engine, "INFOVOX", StringComparison.OrdinalIgnoreCase);
        }

        private static string ProgIdOf(string engine)
        {
            return IsSapi5(engine) ? "SAPI.SpVoice" : "Speech.VoiceText";
        }

        // Voix SAPI5 installées sur ce PC (Infovox comprise).
        public static string[] ListVoices()
        {
            var names = new System.Collections.Generic.List<string>();
            var type = Type.GetTypeFromProgID("SAPI.SpVoice");
            if (type == null) return names.ToArray();
            object voice = null;
            try
            {
                voice = Activator.CreateInstance(type);
                var voices = Call(voice, "GetVoices");
                var count = (int)Get(voices, "Count");
                for (var index = 0; index < count; index++)
                {
                    var description = Call(Call(voices, "Item", index), "GetDescription") as string;
                    if (!string.IsNullOrEmpty(description)) names.Add(description);
                }
            }
            catch (Exception) { }
            finally { if (voice != null) { try { System.Runtime.InteropServices.Marshal.ReleaseComObject(voice); } catch (Exception) { } } }
            return names.ToArray();
        }

        // Dossier d'Infovox Desktop 2.2 s'il est installé.
        public static string InfovoxFolder()
        {
            foreach (var root in new[] { Environment.GetEnvironmentVariable("ProgramFiles(x86)"), Environment.GetEnvironmentVariable("ProgramFiles") })
            {
                if (string.IsNullOrEmpty(root)) continue;
                var folder = System.IO.Path.Combine(root, @"Acapela Group\Infovox Desktop 2.2");
                if (System.IO.Directory.Exists(folder)) return folder;
            }
            return null;
        }

        public static bool InfovoxInstalled() { return InfovoxFolder() != null; }

        // Chemin de SpeechPad.exe (livré avec Infovox Desktop) ; null s'il est absent. Simple détection, rien n'est lancé.
        public static string SpeechPadPath()
        {
            var folder = InfovoxFolder();
            if (folder == null) return null;
            var path = System.IO.Path.Combine(folder, "SpeechPad.exe");
            return System.IO.File.Exists(path) ? path : null;
        }

        private static readonly List<System.Diagnostics.Process> Children = new List<System.Diagnostics.Process>();

        public static void Cancel()
        {
            Interlocked.Increment(ref _generation);
            lock (Children)
            {
                foreach (var child in Children) { try { if (!child.HasExited) child.Kill(); } catch (Exception) { } }
            }
        }

        // Garde-fou : un moteur qui ne signale jamais la fin ne doit pas lire sans fin.
        private static double MaxDurationMs(string text)
        {
            return 5000 + 150.0 * (text == null ? 0 : text.Length);
        }

        // Voix Infovox (ELAN TTS) française installée sur ce poste : Claire d'abord, sinon une autre voix française ; null si aucune.
        public static string FindInfovoxVoice()
        {
            // La voix SAPI4 de SpeechPad est la référence ; la version SAPI5 n'est qu'un repli.
            if (Sapi4Claire() != Guid.Empty) return Sapi4Voice;
            var voices = InstalledVoices();
            string any = null, claire = null, installed = null;
            foreach (var description in voices)
            {
                // Infovox Desktop 2.2 (dossier Acapela Group) enregistre « Claire (French) SAPI5 ».
                if (description.IndexOf("Claire", StringComparison.OrdinalIgnoreCase) >= 0 && description.IndexOf("French", StringComparison.OrdinalIgnoreCase) >= 0
                    && description.IndexOf("ELAN", StringComparison.OrdinalIgnoreCase) < 0)
                {
                    installed = description;
                    continue;
                }
                if (description.IndexOf("ELAN TTS French", StringComparison.OrdinalIgnoreCase) < 0) continue;
                if (description.IndexOf("Claire", StringComparison.OrdinalIgnoreCase) >= 0)
                {
                    if (claire == null || description.IndexOf("22Khz", StringComparison.OrdinalIgnoreCase) >= 0) claire = description;
                    continue;
                }
                if (any == null) any = description;
            }
            return installed ?? claire ?? any;
        }

        // Voix SAPI5 installées (même visibilité 32/64 bits que le processus appelant). Liste vide si le moteur est absent.
        public static List<string> InstalledVoices()
        {
            var result = new List<string>();
            try
            {
                var type = Type.GetTypeFromProgID("SAPI.SpVoice");
                if (type == null) return result;
                var voice = Activator.CreateInstance(type);
                try
                {
                    var voices = Call(voice, "GetVoices");
                    var count = (int)Get(voices, "Count");
                    for (var index = 0; index < count; index++)
                    {
                        var description = Call(Call(voices, "Item", index), "GetDescription") as string;
                        if (!string.IsNullOrEmpty(description)) result.Add(description);
                    }
                }
                finally { try { System.Runtime.InteropServices.Marshal.ReleaseComObject(voice); } catch (Exception) { } }
            }
            catch (Exception) { }
            return result;
        }

        // Lit le texte puis appelle done(null) ou done(message d'erreur), depuis le thread de lecture.
        public static void Speak(string text, TtsNorm norm, Action<string> done)
        {
            var generation = _generation;
            var finished = 0;
            Action<string> finish = error =>
            {
                if (Interlocked.Exchange(ref finished, 1) == 0 && done != null) done(error);
            };
            var thread = new Thread(() =>
            {
                string error = null;
                try { Run(text, norm ?? new TtsNorm(), generation); }
                catch (Exception exception) { error = (exception.InnerException ?? exception).Message; }
                finish(error);
            });
            thread.SetApartmentState(ApartmentState.STA);
            thread.IsBackground = true;
            thread.Start();

            // Un moteur qui se bloque dans un appel COM ne rend jamais la main : on libère l'interface.
            var watchdog = new Thread(() =>
            {
                if (!thread.Join((int)MaxDurationMs(text) + 4000))
                    finish("Le moteur vocal ne répond pas (SAPI4 : vérifiez la voix du panneau « Parole » de Windows).");
            });
            watchdog.IsBackground = true;
            watchdog.Start();
        }

        // Lecture dans un processus séparé : un moteur natif qui plante (violation d'accès) ne peut pas être rattrapé en .NET 4
        // et fermerait le logiciel. Args : /tts moteur vitesse volume voix(base64) texte(base64) pitch voixImposée(0/1).
        // Cancel() arrête la lecture en cours ; done(null) est alors appelé, comme pour Speak.
        public static void SpeakIsolated(string text, TtsNorm norm, Action<string> done)
        {
            norm = norm ?? new TtsNorm();
            var generation = _generation;
            var thread = new Thread(() =>
            {
                string error = null;
                try
                {
                    Func<string, string> b64 = s => Convert.ToBase64String(System.Text.Encoding.UTF8.GetBytes(s ?? string.Empty));
                    var arguments = string.Format(System.Globalization.CultureInfo.InvariantCulture, "/tts {0} {1} {2} \"{3}\" \"{4}\" {5} {6}",
                        norm.Engine, norm.Rate, norm.Volume, b64(norm.Voice), b64(text), norm.Pitch, norm.UseSelectedVoice ? 1 : 0);
                    var info = new System.Diagnostics.ProcessStartInfo(System.Reflection.Assembly.GetEntryAssembly().Location, arguments)
                        { UseShellExecute = false, CreateNoWindow = true, RedirectStandardOutput = true, StandardOutputEncoding = System.Text.Encoding.UTF8 };
                    using (var process = System.Diagnostics.Process.Start(info))
                    {
                        lock (Children) Children.Add(process);
                        try
                        {
                            if (generation != _generation) { try { process.Kill(); } catch (Exception) { } }
                            // Le processus n'écrit qu'un court message d'erreur : attendre sa fin avant de le lire ne peut pas le bloquer.
                            if (!process.WaitForExit((int)MaxDurationMs(text) + 10000)) { try { process.Kill(); } catch (Exception) { } error = "Le moteur vocal ne répond pas."; }
                            else if (process.ExitCode != 0)
                            {
                                var output = process.StandardOutput.ReadToEnd().Trim();
                                error = output.Length == 0 ? "Le moteur vocal a planté (violation de mémoire). Vérifiez l'installation et la licence d'Infovox, ou choisissez une autre voix." : output;
                            }
                        }
                        finally { lock (Children) Children.Remove(process); }
                    }
                }
                catch (Exception exception) { error = exception.Message; }
                if (generation != _generation) error = null;
                if (done != null) done(error);
            });
            thread.IsBackground = true;
            thread.Start();
        }

        [System.Runtime.InteropServices.DllImport("kernel32.dll")]
        private static extern uint SetErrorMode(uint mode);

        // Point d'entrée du processus de lecture ; retourne le code de sortie.
        public static int RunChild(string[] args)
        {
            // Un moteur vocal qui plante doit terminer ce processus tout de suite, sans boîte « a cessé de fonctionner » qui le retiendrait.
            try { SetErrorMode(0x0001 | 0x0002); } catch (Exception) { }
            try
            {
                Func<string, string> unb64 = s => System.Text.Encoding.UTF8.GetString(Convert.FromBase64String(s));
                var inv = System.Globalization.CultureInfo.InvariantCulture;
                var norm = new TtsNorm { Engine = args[1], Rate = int.Parse(args[2], inv), Volume = int.Parse(args[3], inv), Voice = unb64(args[4]) };
                if (args.Length > 6) norm.Pitch = int.Parse(args[6], inv);
                if (args.Length > 7) norm.UseSelectedVoice = args[7] == "1";
                Run(unb64(args[5]), norm, _generation);
                return 0;
            }
            catch (Exception exception)
            {
                // UTF-8 explicite : sans console, l'encodage par défaut diffère entre ce processus et celui qui lit le message.
                var message = System.Text.Encoding.UTF8.GetBytes((exception.InnerException ?? exception).Message);
                using (var output = Console.OpenStandardOutput()) output.Write(message, 0, message.Length);
                return 1;
            }
        }

        private static object Get(object target, string name) { return target.GetType().InvokeMember(name, BindingFlags.GetProperty, null, target, null); }
        private static void Set(object target, string name, object value) { target.GetType().InvokeMember(name, BindingFlags.SetProperty, null, target, new[] { value }); }
        private static object Call(object target, string name, params object[] args) { return target.GetType().InvokeMember(name, BindingFlags.InvokeMethod, null, target, args); }

        private static void Run(string text, TtsNorm norm, int generation)
        {
            if (generation != _generation) return;
            // La préécoute peut imposer une voix locale sans changer la sélection automatique de l'UC.
            var infovox = norm.UseSelectedVoice
                ? (norm.Voice == Sapi4Voice ? Sapi4Voice : null)
                : FindInfovoxVoice();
            if (infovox == Sapi4Voice)
            {
                Exception failure = null;
                var worker = new Thread(() =>
                {
                    try { Sapi4.Speak(Sapi4Claire(), text, norm.Rate, norm.Volume, (int)MaxDurationMs(text), () => generation != _generation, norm.Pitch); }
                    catch (Exception exception) { failure = exception; }
                });
                worker.SetApartmentState(ApartmentState.MTA);
                worker.IsBackground = true;
                worker.Start();
                worker.Join();
                if (failure != null) throw failure;
                return;
            }
            if (infovox != null) norm = new TtsNorm { Engine = "SAPI5", Voice = infovox, Rate = norm.Rate, Volume = norm.Volume, Pitch = norm.Pitch };
            else if (norm.Voice == ClaireTice) norm = new TtsNorm { Engine = "SAPI4", Voice = string.Empty, Rate = norm.Rate, Volume = norm.Volume, Pitch = norm.Pitch };
            var sapi5 = IsSapi5(norm.Engine);
            var type = Type.GetTypeFromProgID(ProgIdOf(norm.Engine));
            if (type == null) throw new InvalidOperationException("Moteur vocal " + (norm.Engine ?? "SAPI4") + " non installé sur ce PC.");
            var voice = Activator.CreateInstance(type);
            try
            {
                if (sapi5)
                {
                    // SAPI5 : vitesse = 3^(Rate/10) ; l'ancien calcul linéaire tronquait 82 % à -1 (quasi inaudible).
                    Set(voice, "Rate", Math.Max(-10, Math.Min(10, (int)Math.Round(10 * Math.Log(Math.Max(50, Math.Min(150, norm.Rate)) / 100.0) / Math.Log(3)))));
                    Set(voice, "Volume", Math.Max(0, Math.Min(100, norm.Volume)));
                    if (!string.IsNullOrEmpty(norm.Voice))
                    {
                        var voices = Call(voice, "GetVoices");
                        var count = (int)Get(voices, "Count");
                        var found = false;
                        for (var index = 0; index < count && !found; index++)
                        {
                            var item = Call(voices, "Item", index);
                            var description = Call(item, "GetDescription") as string;
                            if (description != null && description.IndexOf(norm.Voice, StringComparison.OrdinalIgnoreCase) >= 0) { Set(voice, "Voice", item); found = true; }
                        }
                        if (!found) throw new InvalidOperationException("Voix « " + norm.Voice + " » introuvable sur ce PC.");
                    }
                    var limit = DateTime.UtcNow.AddMilliseconds(MaxDurationMs(text));
                    var spoken = "<pitch absmiddle=\"" + Math.Max(-10, Math.Min(10, norm.Pitch)) + "\">" + System.Security.SecurityElement.Escape(text) + "</pitch>";
                    Call(voice, "Speak", spoken, 9);
                    while (!(bool)Call(voice, "WaitUntilDone", 100))
                    {
                        if (generation != _generation || DateTime.UtcNow > limit) { Call(voice, "Speak", string.Empty, 3); break; }
                    }
                }
                else
                {
                    Call(voice, "Register", string.Empty, "IneoRbe");
                    Set(voice, "Enabled", 1);
                    if (norm.Pitch != 0) throw new InvalidOperationException("Cette voix SAPI4 ne permet pas le réglage du pitch. Utilisez Claire Infovox ou une voix SAPI5.");
                    try { Set(voice, "Speed", Math.Max(1, (int)(150 * norm.Rate / 100.0))); } catch (Exception) { }
                    var limit = DateTime.UtcNow.AddMilliseconds(MaxDurationMs(text));
                    Call(voice, "Speak", text, 0);
                    while ((bool)Get(voice, "IsSpeaking"))
                    {
                        if (generation != _generation || DateTime.UtcNow > limit) { Call(voice, "StopSpeaking"); break; }
                        Thread.Sleep(80);
                    }
                }
            }
            finally
            {
                try { System.Runtime.InteropServices.Marshal.ReleaseComObject(voice); } catch (Exception) { }
            }
        }

        // Remplace {ligne} {destination} {arret} {correspondances} dans un texte de norme.
        public static string Fill(string template, string line, string destination, string stop, string correspondences)
        {
            return Fill(template, line, destination, stop, correspondences, null);
        }

        // {ville} : ville de l'arrêt annoncé (ou du terminus).
        public static string Fill(string template, string line, string destination, string stop, string correspondences, string city)
        {
            var values = new System.Collections.Generic.Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
            {
                { "ville", city }, { "ligne", line }, { "destination", destination }, { "terminus", destination },
                { "arret", stop }, { "arrêt", stop }, { "correspondances", correspondences }, { "correspondance", correspondences },
            };
            // Tolère la casse, les espaces et les doubles accolades ({VILLE}, { arret }, {{ligne}}).
            return System.Text.RegularExpressions.Regex.Replace(template ?? string.Empty, @"\{+\s*([A-Za-zéÉ]+)\s*\}+", match =>
            {
                string value;
                return values.TryGetValue(match.Groups[1].Value, out value) ? (value ?? string.Empty) : match.Value;
            });
        }
    }
}
