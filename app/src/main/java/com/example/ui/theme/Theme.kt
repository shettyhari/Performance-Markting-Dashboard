package com.example.ui.theme

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.R

// Qlarity Brand Palette (Linen 60% / Navy 30% / Amber 10%)
val Navy = Color(0xFF14213D)
val NavyLight = Color(0xFF1F3158)
val NavyDeep = Color(0xFF0C1527)
val Linen = Color(0xFFF1ECE3)
val LinenDark = Color(0xFFE8E1D5)
val LinenBorder = Color(0xFFDED6C8)
val Amber = Color(0xFFFFB020)
val AmberDark = Color(0xFFE59A12)
val AmberSoft = Color(0xFFFFF4E0)
val AmberText = Color(0xFF8A5508)
val SlateText = Color(0xFF1C2D52)
val SlateMuted = Color(0xFF52607B)
val NavySoft = Color(0xFFE8EBF2)

val GoodGreen = Color(0xFF137333)
val GoodSoft = Color(0xFFE6F4EA)
val WarnAmber = Color(0xFF9A5200)
val WarnSoft = Color(0xFFFEF7E0)
val BadRed = Color(0xFFC5221F)
val BadSoft = Color(0xFFFCE8E6)

val MetaBlue = Color(0xFF0081FB)
val GoogleBlue = Color(0xFF4285F4)

@Immutable
data class SemanticColors(
    val good: Color,
    val goodSoft: Color,
    val warn: Color,
    val warnSoft: Color,
    val bad: Color,
    val badSoft: Color,
    val amber: Color,
    val amberSoft: Color,
    val amberText: Color,
    val muted: Color,
    val border: Color,
    val chartRevenue: Color,
    val chartSpend: Color,
    val navySurface: Color
)

private val LightSemanticColors = SemanticColors(
    good = GoodGreen,
    goodSoft = GoodSoft,
    warn = WarnAmber,
    warnSoft = WarnSoft,
    bad = BadRed,
    badSoft = BadSoft,
    amber = Amber,
    amberSoft = AmberSoft,
    amberText = AmberText,
    muted = SlateMuted,
    border = LinenBorder,
    chartRevenue = Navy,
    chartSpend = Amber,
    navySurface = Navy
)

private val DarkSemanticColors = SemanticColors(
    good = Color(0xFF6DD58C),
    goodSoft = Color(0xFF143522),
    warn = Color(0xFFFFCB6B),
    warnSoft = Color(0xFF3E2B0C),
    bad = Color(0xFFF28B82),
    badSoft = Color(0xFF421918),
    amber = Amber,
    amberSoft = Color(0xFF3A2C12),
    amberText = Amber,
    muted = Color(0xFFA9B6CC),
    border = Color(0xFF283A61),
    chartRevenue = Color(0xFF7CA4F8),
    chartSpend = Amber,
    navySurface = NavyDeep
)

val LocalSemanticColors = staticCompositionLocalOf { LightSemanticColors }

val PlayfairDisplayFamily = FontFamily(
    Font(R.font.playfair_display, FontWeight.Bold)
)

val InterFamily = FontFamily(
    Font(R.font.inter, FontWeight.Normal)
)

private val LightColors = lightColorScheme(
    primary = Navy,
    onPrimary = Color.White,
    primaryContainer = NavySoft,
    onPrimaryContainer = Navy,
    secondary = Amber,
    onSecondary = Navy,
    secondaryContainer = AmberSoft,
    onSecondaryContainer = AmberText,
    tertiary = AmberDark,
    onTertiary = Color.White,
    background = Linen,
    onBackground = Navy,
    surface = Color.White,
    onSurface = SlateText,
    surfaceVariant = LinenDark,
    onSurfaceVariant = SlateMuted,
    outline = LinenBorder,
    outlineVariant = LinenDark,
    error = BadRed,
    onError = Color.White,
    errorContainer = BadSoft,
    onErrorContainer = BadRed
)

private val DarkColors = darkColorScheme(
    primary = Amber,
    onPrimary = NavyDeep,
    primaryContainer = NavyLight,
    onPrimaryContainer = Color.White,
    secondary = Linen,
    onSecondary = NavyDeep,
    secondaryContainer = Color(0xFF26385E),
    onSecondaryContainer = Amber,
    tertiary = AmberDark,
    onTertiary = NavyDeep,
    background = NavyDeep,
    onBackground = Linen,
    surface = Navy,
    onSurface = Color(0xFFF1F4FA),
    surfaceVariant = NavyLight,
    onSurfaceVariant = Color(0xFFA9B6CC),
    outline = Color(0xFF2A3E69),
    outlineVariant = Color(0xFF1F3158),
    error = Color(0xFFF28B82),
    onError = NavyDeep,
    errorContainer = Color(0xFF421918),
    onErrorContainer = Color(0xFFF28B82)
)

val QlarityTypography = Typography(
    displaySmall = TextStyle(
        fontFamily = PlayfairDisplayFamily,
        fontWeight = FontWeight.Bold,
        fontSize = 28.sp,
        lineHeight = 34.sp,
        letterSpacing = (-0.5).sp
    ),
    headlineMedium = TextStyle(
        fontFamily = PlayfairDisplayFamily,
        fontWeight = FontWeight.Bold,
        fontSize = 24.sp,
        lineHeight = 30.sp,
        letterSpacing = (-0.3).sp
    ),
    headlineSmall = TextStyle(
        fontFamily = PlayfairDisplayFamily,
        fontWeight = FontWeight.Bold,
        fontSize = 20.sp,
        lineHeight = 26.sp,
        letterSpacing = (-0.2).sp
    ),
    titleLarge = TextStyle(
        fontFamily = InterFamily,
        fontWeight = FontWeight.Bold,
        fontSize = 18.sp,
        lineHeight = 24.sp
    ),
    titleMedium = TextStyle(
        fontFamily = InterFamily,
        fontWeight = FontWeight.SemiBold,
        fontSize = 16.sp,
        lineHeight = 22.sp
    ),
    titleSmall = TextStyle(
        fontFamily = InterFamily,
        fontWeight = FontWeight.SemiBold,
        fontSize = 14.sp,
        lineHeight = 19.sp
    ),
    bodyLarge = TextStyle(
        fontFamily = InterFamily,
        fontWeight = FontWeight.Normal,
        fontSize = 15.sp,
        lineHeight = 22.sp
    ),
    bodyMedium = TextStyle(
        fontFamily = InterFamily,
        fontWeight = FontWeight.Normal,
        fontSize = 14.sp,
        lineHeight = 20.sp
    ),
    bodySmall = TextStyle(
        fontFamily = InterFamily,
        fontWeight = FontWeight.Normal,
        fontSize = 12.sp,
        lineHeight = 16.sp
    ),
    labelLarge = TextStyle(
        fontFamily = InterFamily,
        fontWeight = FontWeight.SemiBold,
        fontSize = 14.sp,
        lineHeight = 18.sp
    ),
    labelMedium = TextStyle(
        fontFamily = InterFamily,
        fontWeight = FontWeight.SemiBold,
        fontSize = 12.sp,
        lineHeight = 16.sp
    ),
    labelSmall = TextStyle(
        fontFamily = InterFamily,
        fontWeight = FontWeight.Medium,
        fontSize = 11.sp,
        lineHeight = 14.sp
    )
)

val QlarityShapes = Shapes(
    small = RoundedCornerShape(10.dp),
    medium = RoundedCornerShape(16.dp),
    large = RoundedCornerShape(22.dp)
)

object QlarityThemeExtras {
    val semantic: SemanticColors
        @Composable get() = LocalSemanticColors.current
}

@Composable
fun QlarityTheme(
    darkTheme: Boolean = false,
    content: @Composable () -> Unit
) {
    val colorScheme = if (darkTheme) DarkColors else LightColors
    val semantic = if (darkTheme) DarkSemanticColors else LightSemanticColors
    CompositionLocalProvider(LocalSemanticColors provides semantic) {
        MaterialTheme(
            colorScheme = colorScheme,
            typography = QlarityTypography,
            shapes = QlarityShapes,
            content = content
        )
    }
}
