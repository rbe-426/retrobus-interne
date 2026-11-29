using System;
using System.Linq;

namespace IneoRbe.Desktop.Services
{
    public static class ApiEndpoints
    {
        private const string ProductionBaseUrl = "https://attractive-kindness-rbe-serveurs.up.railway.app/api/ineo-rbe-desktop";
        private static readonly string BaseUrl = ResolveBaseUrl();
        private static readonly string[] Hosts = { new Uri(ProductionBaseUrl).Host };

        public const string UserAgent = "IneoRbeDesktop/1.0";

        // Racine de l'API RétroBus (…/api), utilisée par l'application Planification.
        public static string ApiRoot { get { return BaseUrl.Substring(0, BaseUrl.LastIndexOf("/ineo-rbe-desktop", StringComparison.Ordinal)); } }
        public static string UpdateUrl { get { return BaseUrl + "/update"; } }
        public static string IdentifyUrl { get { return BaseUrl + "/identify"; } }
        public static string SyncUrl { get { return BaseUrl + "/sync"; } }
        public static string PositionUrl { get { return BaseUrl + "/position"; } }
        public static string ServiceEventUrl { get { return BaseUrl + "/service-event"; } }
        public static string SimulationUrl(string serial) { return BaseUrl + "/simulation?serial=" + Uri.EscapeDataString(serial); }
        public static string ContentRevisionUrl { get { return BaseUrl + "/content-revision"; } }
        public static string MaintenanceCheckUrl { get { return BaseUrl + "/maintenance/check"; } }

        public static string MediaUrl(string mediaId)
        {
            return BaseUrl + "/media/" + Uri.EscapeDataString(mediaId);
        }

        public static string ContentUrl(string serial)
        {
            return BaseUrl + "/content?serial=" + Uri.EscapeDataString(serial);
        }

        public static string VoiceTestUrl(string serial)
        {
            return BaseUrl + "/voice-test?serial=" + Uri.EscapeDataString(serial);
        }

        public static string FlashesUrl(string serial, double? latitude, double? longitude, bool inService)
        {
            var url = BaseUrl + "/flashes?serial=" + Uri.EscapeDataString(serial) + "&service=" + (inService ? "1" : "0");
            if (latitude.HasValue && longitude.HasValue)
                url += "&lat=" + latitude.Value.ToString(System.Globalization.CultureInfo.InvariantCulture) + "&lng=" + longitude.Value.ToString(System.Globalization.CultureInfo.InvariantCulture);
            return url;
        }

        public static string FlashAckUrl(string serial, string id)
        {
            return BaseUrl + "/flashes/" + Uri.EscapeDataString(id) + "/ack?serial=" + Uri.EscapeDataString(serial);
        }

        public static string ContentFileUrl(string storedName)
        {
            return BaseUrl + "/content-file/" + Uri.EscapeDataString(storedName);
        }

        // Serveurs joignables par le client TLS embarqué (anciens Windows) : uniquement l'API RétroBus.
        public static bool IsTrustedHost(string host)
        {
            return Hosts.Any(item => string.Equals(item, host, StringComparison.OrdinalIgnoreCase));
        }

        // Test en développement : INEO_RBE_API_BASE peut pointer vers un serveur local (http://localhost... ou http://127.0.0.1...),
        // jamais vers une adresse distante.
        private static string ResolveBaseUrl()
        {
            var overrideUrl = (Environment.GetEnvironmentVariable("INEO_RBE_API_BASE") ?? string.Empty).Trim().TrimEnd('/');
            Uri uri;
            if (Uri.TryCreate(overrideUrl, UriKind.Absolute, out uri) && uri.Scheme == Uri.UriSchemeHttp && uri.IsLoopback) return overrideUrl;
            return ProductionBaseUrl;
        }
    }
}
