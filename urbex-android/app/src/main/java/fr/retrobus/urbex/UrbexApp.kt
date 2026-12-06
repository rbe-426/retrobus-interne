package fr.retrobus.urbex

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

private val Blue = Color(0xFF1E4FD8)
private val Ink = Color(0xFF0F172A)

private enum class Page(val label: String, val icon: ImageVector) {
    HOME("Accueil", Icons.Filled.Home),
    VEHICLES("Carnet véhicule", Icons.Filled.DirectionsBus),
    AG("Assemblée générale", Icons.Filled.HowToVote),
    PROFILE("Mon compte", Icons.Filled.Person)
}

@Composable
fun UrbexApp(api: Api) {
    MaterialTheme(colorScheme = lightColorScheme(primary = Blue)) {
        var session by remember { mutableStateOf<Session?>(api.savedSession()) }
        val current = session
        if (current == null) LoginScreen(api) { session = it }
        else Shell(current) { api.logout(); session = null }
    }
}

@Composable
private fun LoginScreen(api: Api, onLogged: (Session) -> Unit) {
    val scope = rememberCoroutineScope()
    var id by remember { mutableStateOf("") }
    var pwd by remember { mutableStateOf("") }
    var error by remember { mutableStateOf("") }
    var loading by remember { mutableStateOf(false) }
    Column(
        Modifier.fillMaxSize().background(Blue).padding(28.dp).systemBarsPadding(),
        verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Logo(72)
        Spacer(Modifier.height(12.dp))
        Text("URBEX", color = Color.White, fontSize = 28.sp, fontWeight = FontWeight.Bold)
        Text("Rétrobus Essonne", color = Color.White.copy(alpha = .8f))
        Spacer(Modifier.height(28.dp))
        Card(colors = CardDefaults.cardColors(containerColor = Color.White)) {
            Column(Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                OutlinedTextField(id, { id = it }, label = { Text("Identifiant (p.nom)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(
                    pwd, { pwd = it }, label = { Text("Mot de passe") }, singleLine = true, modifier = Modifier.fillMaxWidth(),
                    visualTransformation = PasswordVisualTransformation(), keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password)
                )
                if (error.isNotBlank()) Text(error, color = Color(0xFFC53030), fontSize = 13.sp)
                Button(
                    enabled = !loading && id.isNotBlank() && pwd.isNotBlank(), modifier = Modifier.fillMaxWidth().height(50.dp),
                    onClick = {
                        loading = true; error = ""
                        scope.launch {
                            runCatching { withContext(Dispatchers.IO) { api.login(id, pwd) } }
                                .onSuccess(onLogged).onFailure { error = it.message ?: "Connexion impossible" }
                            loading = false
                        }
                    }
                ) { Text(if (loading) "Connexion…" else "Se connecter") }
            }
        }
    }
}

@Composable
private fun Logo(size: Int) {
    // Carré bleu provisoire en attendant le logo URBEX
    Box(Modifier.size(size.dp).clip(RoundedCornerShape((size / 4).dp)).background(Blue), contentAlignment = Alignment.Center) {
        Text("U", color = Color.White, fontSize = (size / 2).sp, fontWeight = FontWeight.Black)
    }
}

// Colonne de gauche rabattable façon Rétromail : carré logo, menus, page principale.
@Composable
private fun Shell(session: Session, onLogout: () -> Unit) {
    var page by remember { mutableStateOf(Page.HOME) }
    var expanded by remember { mutableStateOf(false) }
    Row(Modifier.fillMaxSize().systemBarsPadding()) {
        Column(
            Modifier.fillMaxHeight().width(if (expanded) 220.dp else 68.dp).background(Ink).padding(vertical = 12.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Box(Modifier.clickable { expanded = !expanded }) { Logo(44) }
            Spacer(Modifier.height(20.dp))
            Page.entries.forEach { p ->
                val selected = p == page
                Row(
                    Modifier.fillMaxWidth().padding(horizontal = 8.dp, vertical = 2.dp).clip(RoundedCornerShape(10.dp))
                        .background(if (selected) Blue else Color.Transparent).clickable { page = p }.padding(12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = if (expanded) Arrangement.Start else Arrangement.Center
                ) {
                    Icon(p.icon, p.label, tint = Color.White)
                    if (expanded) { Spacer(Modifier.width(12.dp)); Text(p.label, color = Color.White, maxLines = 1) }
                }
            }
            Spacer(Modifier.weight(1f))
            Row(
                Modifier.fillMaxWidth().padding(horizontal = 8.dp).clickable(onClick = onLogout).padding(12.dp),
                horizontalArrangement = if (expanded) Arrangement.Start else Arrangement.Center
            ) {
                Icon(Icons.Filled.Logout, "Déconnexion", tint = Color.White.copy(alpha = .7f))
                if (expanded) { Spacer(Modifier.width(12.dp)); Text("Déconnexion", color = Color.White.copy(alpha = .7f)) }
            }
        }
        Column(Modifier.weight(1f).fillMaxHeight().padding(20.dp)) {
            Text(page.label, fontSize = 24.sp, fontWeight = FontWeight.Bold, color = Ink)
            Spacer(Modifier.height(12.dp))
            when (page) {
                Page.HOME -> Text("Bonjour ${session.displayName}.")
                Page.PROFILE -> Text("${session.displayName}\n${session.username}\n${session.roles.joinToString(", ")}")
                else -> Text("Page en cours de refonte.", color = Color.Gray)
            }
        }
    }
}
