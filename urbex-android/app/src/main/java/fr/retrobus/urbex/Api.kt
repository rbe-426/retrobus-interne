package fr.retrobus.urbex

import android.content.Context
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

class ApiException(message: String, val code: Int = 0) : Exception(message)

data class Session(val token: String, val username: String, val displayName: String, val roles: List<String>)

// Client HTTP minimal vers l'API URBEX existante (JWT + jeton CSRF pour les mutations).
class Api(context: Context) {
    private val prefs = EncryptedSharedPreferences.create(
        context, "urbex_session",
        MasterKey.Builder(context).setKeyScheme(MasterKey.KeyScheme.AES256_GCM).build(),
        EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
        EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
    )
    private var csrf: String? = null

    fun savedSession(): Session? {
        val token = prefs.getString("token", null) ?: return null
        return Session(
            token, prefs.getString("username", "") ?: "", prefs.getString("name", "") ?: "",
            (prefs.getString("roles", "") ?: "").split(",").filter { it.isNotBlank() }
        )
    }

    fun logout() { prefs.edit().clear().apply(); csrf = null }

    // Identifiants de la forme p.nom : connexion membre ; sinon compte administrateur.
    fun login(identifier: String, password: String): Session {
        val id = identifier.trim()
        val member = id.contains('.') || id.contains('@')
        val body = if (member) JSONObject().put("identifier", id).put("password", password)
        else JSONObject().put("email", id.lowercase()).put("password", password)
        val json = request(if (member) "/api/auth/member-login" else "/api/auth/login", "POST", body, null)
        val user = json.optJSONObject("user") ?: JSONObject()
        val roles = user.optJSONArray("roles")?.let { a -> (0 until a.length()).map { a.getString(it) } }
            ?: listOfNotNull(user.optString("role").ifBlank { null })
        val name = listOf(user.optString("prenom", user.optString("firstName")), user.optString("nom", user.optString("lastName")))
            .filter { it.isNotBlank() }.joinToString(" ").ifBlank { id }
        val session = Session(json.getString("token"), id, name, roles)
        prefs.edit().putString("token", session.token).putString("username", id)
            .putString("name", name).putString("roles", roles.joinToString(",")).apply()
        return session
    }

    fun get(path: String, session: Session): JSONObject = request(path, "GET", null, session)

    fun send(path: String, method: String, body: JSONObject, session: Session): JSONObject {
        if (csrf == null) csrf = request("/api/csrf-token", "GET", null, null).optString("csrfToken").ifBlank { null }
        return request(path, method, body, session, csrf)
    }

    private fun request(path: String, method: String, body: JSONObject?, session: Session?, csrfToken: String? = null): JSONObject {
        val conn = URL(BuildConfig.API_BASE + path).openConnection() as HttpURLConnection
        try {
            conn.requestMethod = method
            conn.connectTimeout = 15000
            conn.readTimeout = 20000
            conn.setRequestProperty("Accept", "application/json")
            session?.let { conn.setRequestProperty("Authorization", "Bearer ${it.token}") }
            csrfToken?.let { conn.setRequestProperty("X-CSRF-Token", it) }
            if (body != null) {
                conn.doOutput = true
                conn.setRequestProperty("Content-Type", "application/json")
                conn.outputStream.use { it.write(body.toString().toByteArray()) }
            }
            val code = conn.responseCode
            val text = (if (code in 200..299) conn.inputStream else conn.errorStream)?.bufferedReader()?.readText().orEmpty()
            val json = runCatching { JSONObject(text) }.getOrDefault(JSONObject())
            if (code !in 200..299) throw ApiException(json.optString("error", "Erreur $code"), code)
            return json
        } finally {
            conn.disconnect()
        }
    }
}
