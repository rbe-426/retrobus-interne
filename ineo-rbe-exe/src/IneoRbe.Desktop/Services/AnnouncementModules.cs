using System;
using System.Collections.Generic;
using System.Linq;
using System.Runtime.Serialization;

namespace IneoRbe.Desktop.Services
{
    [DataContract]
    public sealed class AnnouncementBlock
    {
        [DataMember(Name = "kind")] public string Kind { get; set; }
        [DataMember(Name = "text")] public string Text { get; set; }
        [DataMember(Name = "announcementId")] public string AnnouncementId { get; set; }
        [DataMember(Name = "pauseMs")] public int PauseMs { get; set; }
        [DataMember(Name = "rate")] public int Rate { get; set; }
        [DataMember(Name = "pitch")] public int Pitch { get; set; }
        public AnnouncementBlock() { Kind = "TEXT"; Text = ""; Rate = 100; PauseMs = 300; }
        public AnnouncementBlock Copy() { return (AnnouncementBlock)MemberwiseClone(); }
    }

    [DataContract]
    public sealed class AnnouncementSequence
    {
        [DataMember(Name = "enabled")] public bool Enabled { get; set; }
        [DataMember(Name = "distanceMeters")] public int DistanceMeters { get; set; }
        [DataMember(Name = "blocks")] public List<AnnouncementBlock> Blocks { get; set; }
        public AnnouncementSequence() { DistanceMeters = 150; Blocks = new List<AnnouncementBlock>(); }
        public AnnouncementSequence Copy()
        {
            return new AnnouncementSequence { Enabled = Enabled, DistanceMeters = DistanceMeters, Blocks = Blocks.Select(b => b.Copy()).ToList() };
        }
        public List<AnnouncementBlock> PlaybackBlocks(Func<AnnouncementBlock, string> resolveText)
        {
            var result = new List<AnnouncementBlock>();
            foreach (var block in Blocks)
            {
                if (block.Kind == "PAUSE" && block.PauseMs == 0) continue;
                if (block.Kind == "PAUSE" || block.Kind == "EXISTING")
                {
                    result.Add(block.Copy());
                    continue;
                }
                var text = resolveText(block);
                if (string.IsNullOrWhiteSpace(text)) continue;
                var previous = result.LastOrDefault();
                if (previous != null && previous.Kind == "TEXT" && previous.Rate == block.Rate && previous.Pitch == block.Pitch)
                    previous.Text += " " + text.Trim();
                else
                {
                    var spoken = block.Copy();
                    spoken.Kind = "TEXT"; spoken.Text = text.Trim();
                    result.Add(spoken);
                }
            }
            return result;
        }
    }

    [DataContract]
    public sealed class StopAnnouncement
    {
        [DataMember(Name = "direction")] public string Direction { get; set; }
        [DataMember(Name = "line")] public string Line { get; set; }
        [DataMember(Name = "city")] public string City { get; set; }
        [DataMember(Name = "label")] public string Label { get; set; }
        [DataMember(Name = "lat")] public double Lat { get; set; }
        [DataMember(Name = "lng")] public double Lng { get; set; }
        [DataMember(Name = "stopText")] public string StopText { get; set; }
        [DataMember(Name = "lineText")] public string LineText { get; set; }
        [DataMember(Name = "directionText")] public string DirectionText { get; set; }
        [DataMember(Name = "custom")] public bool Custom { get; set; }
        [DataMember(Name = "before")] public AnnouncementSequence Before { get; set; }
        [DataMember(Name = "arrival")] public AnnouncementSequence Arrival { get; set; }
    }

    [DataContract]
    public sealed class LineAnnouncements
    {
        [DataMember(Name = "custom")] public bool Custom { get; set; }
        public LineAnnouncements() { Custom = true; }
        [OnDeserializing] private void OnDeserializing(StreamingContext context) { Custom = true; }
        [DataMember(Name = "line")] public string Line { get; set; }
        [DataMember(Name = "direction")] public string Direction { get; set; }
        [DataMember(Name = "lineText")] public string LineText { get; set; }
        [DataMember(Name = "destination")] public string Destination { get; set; }
        [DataMember(Name = "before")] public AnnouncementSequence Before { get; set; }
        [DataMember(Name = "arrival")] public AnnouncementSequence Arrival { get; set; }
        [DataMember(Name = "intro")] public AnnouncementSequence Intro { get; set; }
        [DataMember(Name = "welcome")] public AnnouncementSequence Welcome { get; set; }
        [DataMember(Name = "terminus")] public AnnouncementSequence Terminus { get; set; }
    }

    [DataContract]
    public sealed class LineTraffic
    {
        [DataMember(Name = "line")] public string Line { get; set; }
        [DataMember(Name = "text")] public string Text { get; set; }
    }

    [DataContract]
    public sealed class AnnouncementModules
    {
        [DataMember(Name = "intro")] public AnnouncementSequence Intro { get; set; }
        [DataMember(Name = "welcome")] public AnnouncementSequence Welcome { get; set; }
        [DataMember(Name = "terminus")] public AnnouncementSequence Terminus { get; set; }
        [DataMember(Name = "lines")] public List<LineAnnouncements> Lines { get; set; }
        [DataMember(Name = "enabled")] public bool Enabled { get; set; }
        [DataMember(Name = "before")] public AnnouncementSequence Before { get; set; }
        [DataMember(Name = "arrival")] public AnnouncementSequence Arrival { get; set; }
        [DataMember(Name = "stops")] public List<StopAnnouncement> Stops { get; set; }
        [DataMember(Name = "traffic")] public List<LineTraffic> Traffic { get; set; }
        public AnnouncementModules() { Defaults(); }
        [OnDeserializing] private void OnDeserializing(StreamingContext context) { Defaults(); }
        private void Defaults()
        {
            Intro = new AnnouncementSequence(); Welcome = new AnnouncementSequence(); Terminus = new AnnouncementSequence();
            Lines = new List<LineAnnouncements>();
            Before = new AnnouncementSequence { Enabled = true, Blocks = new List<AnnouncementBlock> {
                new AnnouncementBlock { Text = "Prochain arrêt" }, new AnnouncementBlock { Kind = "PAUSE" }, new AnnouncementBlock { Kind = "STOP" }
            } };
            Arrival = new AnnouncementSequence { DistanceMeters = 80 };
            Stops = new List<StopAnnouncement>();
            Traffic = new List<LineTraffic>();
        }
        private LineAnnouncements LineOf(StopAnnouncement stop)
        {
            return Lines.FirstOrDefault(l => l.Line == stop.Line && l.Direction == stop.Direction);
        }
        // Le numéro de ligne et la destination se règlent une fois par ligne / sens ; les valeurs d'arrêt ne servent que sans réglage de ligne.
        public string LineTextOf(StopAnnouncement stop) { var line = LineOf(stop); return line == null ? stop.LineText : line.LineText; }
        public string DirectionTextOf(StopAnnouncement stop) { var line = LineOf(stop); return line == null ? stop.DirectionText : line.Destination; }
        public AnnouncementSequence Sequence(StopAnnouncement stop, bool arrival)
        {
            var line = LineOf(stop);
            return stop.Custom ? (arrival ? stop.Arrival : stop.Before) :
                line != null && line.Custom ? (arrival ? line.Arrival : line.Before) : (arrival ? Arrival : Before);
        }
        // Annonces effectives d'une ligne / d'un sens : les siennes si elle est personnalisée, sinon le modèle général.
        public LineAnnouncements ResolveLine(LineAnnouncements line)
        {
            Func<AnnouncementSequence, AnnouncementSequence, AnnouncementSequence> pick = (own, general) => ((line.Custom ? own : general) ?? new AnnouncementSequence()).Copy();
            return new LineAnnouncements {
                Line = line.Line, Direction = line.Direction, LineText = line.LineText, Destination = line.Destination, Custom = line.Custom,
                Before = pick(line.Before, Before), Arrival = pick(line.Arrival, Arrival),
                Intro = pick(line.Intro, Intro), Welcome = pick(line.Welcome, Welcome), Terminus = pick(line.Terminus, Terminus)
            };
        }
        public StopAnnouncement Find(string line, string city, string label, double lat, double lng, string direction = null)
        {
            return Stops.Where(s => string.IsNullOrEmpty(s.Direction) || s.Direction == direction)
                .OrderByDescending(s => s.Direction == direction).FirstOrDefault(s => s.Line == line && s.City == (city ?? "") && s.Label == (label ?? "") &&
                Math.Abs(s.Lat - lat) < 0.00001 && Math.Abs(s.Lng - lng) < 0.00001);
        }
        public string Text(AnnouncementBlock block, StopAnnouncement stop)
        {
            switch (block.Kind)
            {
                case "STOP": return stop.StopText;
                case "LINE": return LineTextOf(stop);
                case "DIRECTION": return DirectionTextOf(stop);
                case "TRAFFIC": var traffic = Traffic.FirstOrDefault(t => t.Line == stop.Line); return traffic == null ? "" : traffic.Text;
                default: return block.Text;
            }
        }
    }
}
