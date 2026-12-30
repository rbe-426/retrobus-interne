using System;
using System.Collections.Generic;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Threading;
using IneoRbe.Planning;

public static class PlanningLoginTests
{
    public static int Main()
    {
        var listener = new TcpListener(IPAddress.Loopback, 0);
        listener.Start();
        Environment.SetEnvironmentVariable("INEO_RBE_API_BASE",
            "http://127.0.0.1:" + ((IPEndPoint)listener.LocalEndpoint).Port + "/api/ineo-rbe-desktop");
        string request = null, body = null;
        Exception serverError = null;
        var server = new Thread(() =>
        {
            try
            {
                using (var client = listener.AcceptTcpClient())
                using (var stream = client.GetStream())
                {
                    stream.ReadTimeout = 5000;
                    var header = new StringBuilder();
                    while (!header.ToString().EndsWith("\r\n\r\n"))
                    {
                        var b = stream.ReadByte();
                        if (b < 0) throw new IOException("Unexpected EOF");
                        header.Append((char)b);
                    }
                    request = header.ToString().Split('\r')[0];
                    var length = 0;
                    foreach (var line in header.ToString().Split('\n'))
                        if (line.StartsWith("Content-Length:", StringComparison.OrdinalIgnoreCase))
                            length = int.Parse(line.Substring(15).Trim());
                    if (header.ToString().IndexOf("100-continue", StringComparison.OrdinalIgnoreCase) >= 0)
                    {
                        var interim = Encoding.ASCII.GetBytes("HTTP/1.1 100 Continue\r\n\r\n");
                        stream.Write(interim, 0, interim.Length);
                    }
                    var bytes = new byte[length];
                    var offset = 0;
                    while (offset < length)
                    {
                        var read = stream.Read(bytes, offset, length - offset);
                        if (read == 0) throw new IOException("Unexpected body EOF");
                        offset += read;
                    }
                    body = Encoding.UTF8.GetString(bytes);
                    var payload = "{\"accessToken\":\"test-only\",\"refreshToken\":\"test-only\",\"user\":{\"firstName\":\"Test\"}}";
                    var response = Encoding.UTF8.GetBytes("HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: " + Encoding.UTF8.GetByteCount(payload) + "\r\nConnection: close\r\n\r\n" + payload);
                    stream.Write(response, 0, response.Length);
                }
            }
            catch (Exception error) { serverError = error; }
        });
        server.IsBackground = true;
        server.Start();
        try
        {
            const string password = "synthetic \"quoted\" \\ test";
            Api.Login("0000-000", password);
            if (!server.Join(5000)) throw new Exception("Local server timed out");
            if (serverError != null) throw serverError;
            var data = Json.Parse(body);
            if (request != "POST /api/auth/member-login HTTP/1.1" ||
                Json.Str(data, "identifier") != "0000-000" || Json.Str(data, "password") != password)
                throw new Exception("Member login contract or password encoding changed");
            Console.WriteLine("PASS: member-login endpoint, identifier and unchanged password transmitted over local HTTP.");
            return 0;
        }
        finally { listener.Stop(); Api.Logout(); }
    }
}
