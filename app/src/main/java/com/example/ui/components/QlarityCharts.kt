package com.example.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.domain.TrendPoint
import com.example.ui.theme.QlarityThemeExtras

@Composable
fun SparklineChart(
    values: List<Float>,
    color: Color,
    modifier: Modifier = Modifier
) {
    Canvas(modifier = modifier) {
        if (values.size < 2) return@Canvas
        val minV = values.minOrNull() ?: 0f
        val maxV = values.maxOrNull() ?: 1f
        val range = (maxV - minV).coerceAtLeast(0.001f)
        val pad = 4f
        val stepX = (size.width - pad * 2) / (values.size - 1)
        val path = Path()
        values.forEachIndexed { idx, v ->
            val x = pad + idx * stepX
            val norm = (v - minV) / range
            val y = size.height - pad - norm * (size.height - pad * 2)
            if (idx == 0) path.moveTo(x, y) else path.lineTo(x, y)
        }
        drawPath(
            path = path,
            color = color,
            style = Stroke(width = 4f, cap = StrokeCap.Round, join = StrokeJoin.Round)
        )
    }
}

@Composable
fun RevenueVsSpendChart(
    points: List<TrendPoint>,
    modifier: Modifier = Modifier
) {
    val sem = QlarityThemeExtras.semantic
    val revColor = sem.chartRevenue
    val spendColor = sem.chartSpend
    val gridColor = sem.border.copy(alpha = 0.65f)

    Column(modifier = modifier.fillMaxWidth()) {
        Canvas(
            modifier = Modifier
                .fillMaxWidth()
                .height(170.dp)
        ) {
            if (points.size < 2) return@Canvas
            val maxVal = (points.maxOf { maxOf(it.revenueLakhs, it.spendLakhs) } * 1.15f).coerceAtLeast(1f)
            val padH = 22f
            val padV = 18f
            val usableW = size.width - padH * 2
            val usableH = size.height - padV * 2
            val stepX = usableW / (points.size - 1)

            // Horizontal gridlines
            for (i in 1..4) {
                val y = padV + usableH * (1f - i / 4f)
                drawLine(
                    color = gridColor,
                    start = Offset(padH, y),
                    end = Offset(size.width - padH, y),
                    strokeWidth = 2f
                )
            }

            fun xOf(i: Int) = padH + i * stepX
            fun yOf(v: Float) = padV + usableH * (1f - (v / maxVal).coerceIn(0f, 1f))

            val revLine = Path()
            val revArea = Path()
            val spendLine = Path()
            points.forEachIndexed { i, p ->
                val x = xOf(i)
                val yr = yOf(p.revenueLakhs)
                val ys = yOf(p.spendLakhs)
                if (i == 0) {
                    revLine.moveTo(x, yr)
                    revArea.moveTo(x, padV + usableH)
                    revArea.lineTo(x, yr)
                    spendLine.moveTo(x, ys)
                } else {
                    revLine.lineTo(x, yr)
                    revArea.lineTo(x, yr)
                    spendLine.lineTo(x, ys)
                }
            }
            revArea.lineTo(xOf(points.lastIndex), padV + usableH)
            revArea.close()

            drawPath(
                path = revArea,
                brush = Brush.verticalGradient(
                    colors = listOf(revColor.copy(alpha = 0.22f), Color.Transparent),
                    startY = padV,
                    endY = padV + usableH
                )
            )
            drawPath(
                path = spendLine,
                color = spendColor,
                style = Stroke(
                    width = 5f,
                    cap = StrokeCap.Round,
                    join = StrokeJoin.Round,
                    pathEffect = PathEffect.dashPathEffect(floatArrayOf(14f, 10f))
                )
            )
            drawPath(
                path = revLine,
                color = revColor,
                style = Stroke(width = 6f, cap = StrokeCap.Round, join = StrokeJoin.Round)
            )
            points.forEachIndexed { i, p ->
                val c = Offset(xOf(i), yOf(p.revenueLakhs))
                drawCircle(color = Color.White, radius = 9f, center = c)
                drawCircle(color = revColor, radius = 9f, center = c, style = Stroke(width = 4.5f))
            }
        }
        Spacer(modifier = Modifier.height(6.dp))
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 4.dp),
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            points.forEach { p ->
                Text(
                    text = p.label,
                    style = MaterialTheme.typography.labelSmall,
                    color = sem.muted
                )
            }
        }
    }
}

@Composable
fun GroupedBarChart(
    labels: List<String>,
    seriesA: List<Float>,
    seriesB: List<Float>,
    colorA: Color,
    colorB: Color,
    modifier: Modifier = Modifier
) {
    val sem = QlarityThemeExtras.semantic
    Column(modifier = modifier.fillMaxWidth()) {
        Canvas(
            modifier = Modifier
                .fillMaxWidth()
                .height(140.dp)
        ) {
            if (labels.isEmpty()) return@Canvas
            val maxV = maxOf(seriesA.maxOrNull() ?: 1f, seriesB.maxOrNull() ?: 1f).coerceAtLeast(1f) * 1.12f
            val groupW = size.width / labels.size
            val barW = (groupW * 0.28f).coerceAtMost(36f)
            val baseY = size.height - 8f
            val chartH = size.height - 20f

            labels.indices.forEach { i ->
                val cx = groupW * i + groupW / 2f
                val hA = (seriesA.getOrElse(i) { 0f } / maxV) * chartH
                val hB = (seriesB.getOrElse(i) { 0f } / maxV) * chartH
                drawRoundRect(
                    color = colorA,
                    topLeft = Offset(cx - barW - 3f, baseY - hA),
                    size = Size(barW, hA),
                    cornerRadius = CornerRadius(6f, 6f)
                )
                drawRoundRect(
                    color = colorB,
                    topLeft = Offset(cx + 3f, baseY - hB),
                    size = Size(barW, hB),
                    cornerRadius = CornerRadius(6f, 6f)
                )
            }
        }
        Spacer(modifier = Modifier.height(6.dp))
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceAround
        ) {
            labels.forEach { lbl ->
                Text(
                    text = lbl.substringBefore(" "),
                    style = MaterialTheme.typography.labelSmall,
                    color = sem.muted,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
        }
    }
}

@Composable
fun HorizontalBarRow(
    label: String,
    valueText: String,
    fraction: Float,
    barColor: Color,
    modifier: Modifier = Modifier
) {
    val sem = QlarityThemeExtras.semantic
    Row(
        modifier = modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(
            text = label,
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurface,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.width(116.dp)
        )
        Box(
            modifier = Modifier
                .weight(1f)
                .height(10.dp)
                .clip(RoundedCornerShape(999.dp))
                .background(MaterialTheme.colorScheme.surfaceVariant)
        ) {
            Box(
                modifier = Modifier
                    .fillMaxWidth(fraction.coerceIn(0.03f, 1f))
                    .height(10.dp)
                    .clip(RoundedCornerShape(999.dp))
                    .background(barColor)
            )
        }
        Spacer(modifier = Modifier.width(10.dp))
        Text(
            text = valueText,
            style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Bold),
            color = MaterialTheme.colorScheme.onSurface,
            modifier = Modifier.width(52.dp)
        )
    }
}
