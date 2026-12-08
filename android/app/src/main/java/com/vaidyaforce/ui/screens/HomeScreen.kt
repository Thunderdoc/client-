package com.vaidyaforce.ui.screens

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.ListAlt
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.TrackChanges
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.unit.dp
import com.vaidyaforce.ui.theme.BrandAmber
import com.vaidyaforce.ui.theme.BrandTeal

@Composable
fun AnimatedTargetRing(
    label: String,
    current: Int,
    target: Int,
    ringColor: Color
) {
    val progress by animateFloatAsState(
        targetValue = (current.toFloat() / target.coerceAtLeast(1)).coerceIn(0f, 1f),
        animationSpec = tween(durationMillis = 450),
        label = "ringProgress"
    )
    Card(modifier = Modifier.fillMaxWidth()) {
        Row(
            modifier = Modifier.padding(16.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            Box(modifier = Modifier.size(72.dp), contentAlignment = Alignment.Center) {
                Canvas(modifier = Modifier.fillMaxSize()) {
                    drawArc(
                        color = Color.Gray.copy(alpha = 0.2f),
                        startAngle = -90f,
                        sweepAngle = 360f,
                        useCenter = false,
                        style = Stroke(width = 16f, cap = StrokeCap.Round)
                    )
                    drawArc(
                        color = ringColor,
                        startAngle = -90f,
                        sweepAngle = 360f * progress,
                        useCenter = false,
                        style = Stroke(width = 16f, cap = StrokeCap.Round)
                    )
                }
                Text("$current/$target", style = MaterialTheme.typography.titleMedium)
            }
            Text(label, style = MaterialTheme.typography.titleSmall)
        }
    }
}

@Composable
fun MrHomeScaffold(
    userName: String,
    isDayStarted: Boolean,
    doctorCallsToday: Int,
    doctorTarget: Int,
    chemistCallsToday: Int,
    chemistTarget: Int,
    onToggleDay: () -> Unit,
    onAddVisitClick: () -> Unit
) {
    Scaffold(
        floatingActionButton = {
            ExtendedFloatingActionButton(
                onClick = onAddVisitClick,
                containerColor = BrandTeal,
                contentColor = Color.White,
                modifier = Modifier.defaultMinSize(minHeight = 48.dp)
            ) {
                Icon(Icons.Default.Add, contentDescription = null)
                Spacer(Modifier.width(8.dp))
                Text("Add Visit")
            }
        },
        bottomBar = {
            NavigationBar {
                NavigationBarItem(selected = true, onClick = {}, icon = { Icon(Icons.Default.Home, null) }, label = { Text("Home") })
                NavigationBarItem(selected = false, onClick = {}, icon = { Icon(Icons.Default.ListAlt, null) }, label = { Text("Visits") })
                NavigationBarItem(selected = false, onClick = {}, icon = { Icon(Icons.Default.TrackChanges, null) }, label = { Text("Targets") })
                NavigationBarItem(selected = false, onClick = {}, icon = { Icon(Icons.Default.Person, null) }, label = { Text("Profile") })
            }
        }
    ) { padding ->
        Column(
            modifier = Modifier.padding(padding).padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            Text("Welcome, $userName", style = MaterialTheme.typography.headlineSmall)
            Button(
                onClick = onToggleDay,
                colors = ButtonDefaults.buttonColors(containerColor = if (isDayStarted) BrandAmber else BrandTeal),
                modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)
            ) {
                Text(if (isDayStarted) "End Day (GPS Stamp)" else "Start Day (GPS Stamp)")
            }
            AnimatedTargetRing("Doctor Calls", doctorCallsToday, doctorTarget, BrandTeal)
            AnimatedTargetRing("Chemist Calls", chemistCallsToday, chemistTarget, BrandAmber)
        }
    }
}
