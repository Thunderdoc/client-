package com.vaidyaforce.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

val BrandTeal = Color(0xFF0B5D5E)
val BrandTealDark = Color(0xFF2DD4BF)
val BrandAmber = Color(0xFFE8A33D)

private val LightColors = lightColorScheme(
    primary = BrandTeal,
    onPrimary = Color.White,
    secondary = BrandAmber,
    onSecondary = Color(0xFF111827),
    background = Color(0xFFF7F9F9),
    surface = Color.White,
    onBackground = Color(0xFF0F172A),
    onSurface = Color(0xFF0F172A),
)

private val DarkColors = darkColorScheme(
    primary = BrandTealDark,
    onPrimary = Color(0xFF062C2D),
    secondary = BrandAmber,
    onSecondary = Color(0xFF111827),
    background = Color(0xFF0B1215),
    surface = Color(0xFF11191E),
    onBackground = Color(0xFFF1F5F9),
    onSurface = Color(0xFFF1F5F9),
)

@Composable
fun VaidyaForceTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit
) {
    MaterialTheme(
        colorScheme = if (darkTheme) DarkColors else LightColors,
        content = content
    )
}
