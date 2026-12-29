package com.example

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.Campaign
import androidx.compose.material.icons.filled.FilterAlt
import androidx.compose.material.icons.filled.Insights
import androidx.compose.material.icons.filled.PieChart
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.TrackChanges
import androidx.compose.material.icons.outlined.Campaign
import androidx.compose.material.icons.outlined.FilterAlt
import androidx.compose.material.icons.outlined.Insights
import androidx.compose.material.icons.outlined.PieChart
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material.icons.outlined.TrackChanges
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.NavigationRail
import androidx.compose.material3.NavigationRailItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.material3.windowsizeclass.ExperimentalMaterial3WindowSizeClassApi
import androidx.compose.material3.windowsizeclass.WindowWidthSizeClass
import androidx.compose.material3.windowsizeclass.calculateWindowSizeClass
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.NavDestination.Companion.hasRoute
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import com.example.ui.LivePhase
import com.example.ui.LiveViewModel
import com.example.ui.MainViewModel
import com.example.ui.screens.AuthGateScreen
import com.example.ui.screens.LiveScreen
import com.example.ui.screens.AskQlaritySheet
import com.example.ui.screens.CampaignsScreen
import com.example.ui.screens.LeadsScreen
import com.example.ui.screens.SettingsScreen
import com.example.ui.screens.SourcesScreen
import com.example.ui.screens.TargetsScreen
import com.example.ui.theme.Amber
import com.example.ui.theme.Navy
import com.example.ui.theme.QlarityTheme
import kotlinx.serialization.Serializable

@Serializable data object LiveRoute
@Serializable data object TargetsRoute
@Serializable data object CampaignsRoute
@Serializable data object LeadsRoute
@Serializable data object SourcesRoute
@Serializable data object SettingsRoute

private data class NavItem(
    val route: Any,
    val labelRes: Int,
    val selectedIcon: ImageVector,
    val unselectedIcon: ImageVector,
    val tag: String
)

private val NAV_ITEMS = listOf(
    NavItem(LiveRoute, R.string.nav_live, Icons.Filled.Insights, Icons.Outlined.Insights, "nav_live"),
    NavItem(TargetsRoute, R.string.nav_targets, Icons.Filled.TrackChanges, Icons.Outlined.TrackChanges, "nav_targets"),
    NavItem(CampaignsRoute, R.string.nav_campaigns, Icons.Filled.Campaign, Icons.Outlined.Campaign, "nav_campaigns"),
    NavItem(LeadsRoute, R.string.nav_leads, Icons.Filled.FilterAlt, Icons.Outlined.FilterAlt, "nav_leads"),
    NavItem(SourcesRoute, R.string.nav_sources, Icons.Filled.PieChart, Icons.Outlined.PieChart, "nav_sources"),
    NavItem(SettingsRoute, R.string.nav_settings, Icons.Filled.Settings, Icons.Outlined.Settings, "nav_settings")
)

class MainActivity : ComponentActivity() {
    @OptIn(ExperimentalMaterial3WindowSizeClassApi::class)
    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        configureAppCheck(this, intent)

        val app = application as QlarityApp
        setContent {
            val widthSizeClass = calculateWindowSizeClass(this).widthSizeClass
            val vm: MainViewModel = viewModel(
                factory = MainViewModel.Factory(app.repository, app.aiRepository)
            )
            val uiState by vm.uiState.collectAsStateWithLifecycle()

            QlarityTheme(darkTheme = uiState.workspace.darkMode) {
                QlarityShell(
                    isWideScreen = widthSizeClass != WindowWidthSizeClass.Compact,
                    vm = vm
                )
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun QlarityShell(
    isWideScreen: Boolean,
    vm: MainViewModel
) {
    val uiState by vm.uiState.collectAsStateWithLifecycle()
    val liveVm: LiveViewModel = viewModel()
    val liveState by liveVm.state.collectAsStateWithLifecycle()

    if (liveState.phase != LivePhase.READY) {
        AuthGateScreen(
            state = liveState,
            onSignIn = liveVm::signIn,
            onPickWorkspace = liveVm::pickWorkspace,
            onSignOut = liveVm::signOut
        )
        return
    }

    val navController = rememberNavController()
    val backStack by navController.currentBackStackEntryAsState()
    val currentDest = backStack?.destination
    val snackbarHostState = remember { SnackbarHostState() }
    var showAskSheet by remember { mutableStateOf(false) }

    LaunchedEffect(uiState.userMessage) {
        val msg = uiState.userMessage
        if (msg != null) {
            snackbarHostState.showSnackbar(msg)
            vm.clearMessage()
        }
    }

    Scaffold(
        contentWindowInsets = WindowInsets.safeDrawing,
        containerColor = MaterialTheme.colorScheme.background,
        snackbarHost = { SnackbarHost(snackbarHostState) },
        topBar = {
            TopAppBar(
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = MaterialTheme.colorScheme.background,
                    titleContentColor = MaterialTheme.colorScheme.onBackground
                ),
                title = {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Image(
                            painter = painterResource(
                                if (uiState.workspace.darkMode) R.drawable.img_qlarity_logo_dark else R.drawable.img_qlarity_logo
                            ),
                            contentDescription = stringResource(R.string.cd_brand_logo),
                            contentScale = ContentScale.Fit,
                            modifier = Modifier.size(width = 112.dp, height = 34.dp)
                        )
                    }
                },
                actions = {
                    IconButton(
                        onClick = { showAskSheet = true },
                        modifier = Modifier.testTag("topbar_ask_qlarity_btn")
                    ) {
                        Box(
                            modifier = Modifier
                                .size(34.dp)
                                .clip(RoundedCornerShape(10.dp))
                                .background(Amber),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(
                                imageVector = Icons.Filled.AutoAwesome,
                                contentDescription = stringResource(R.string.cd_ask_qlarity),
                                tint = Navy,
                                modifier = Modifier.size(18.dp)
                            )
                        }
                    }
                    Spacer(modifier = Modifier.width(6.dp))
                }
            )
        },
        bottomBar = {
            if (!isWideScreen) {
                NavigationBar(containerColor = MaterialTheme.colorScheme.surface) {
                    NAV_ITEMS.forEach { item ->
                        val selected = when (item.route) {
                            is LiveRoute -> currentDest?.hasRoute<LiveRoute>() == true
                            is TargetsRoute -> currentDest?.hasRoute<TargetsRoute>() == true
                            is CampaignsRoute -> currentDest?.hasRoute<CampaignsRoute>() == true
                            is LeadsRoute -> currentDest?.hasRoute<LeadsRoute>() == true
                            is SourcesRoute -> currentDest?.hasRoute<SourcesRoute>() == true
                            is SettingsRoute -> currentDest?.hasRoute<SettingsRoute>() == true
                            else -> false
                        }
                        NavigationBarItem(
                            selected = selected,
                            onClick = {
                                navController.navigate(item.route) {
                                    popUpTo(LiveRoute) { saveState = true }
                                    launchSingleTop = true
                                    restoreState = true
                                }
                            },
                            icon = {
                                Icon(
                                    imageVector = if (selected) item.selectedIcon else item.unselectedIcon,
                                    contentDescription = stringResource(item.labelRes)
                                )
                            },
                            label = { Text(stringResource(item.labelRes)) },
                            alwaysShowLabel = false,
                            colors = NavigationBarItemDefaults.colors(
                                selectedIconColor = MaterialTheme.colorScheme.primary,
                                indicatorColor = Amber.copy(alpha = 0.25f)
                            ),
                            modifier = Modifier.testTag(item.tag)
                        )
                    }
                }
            }
        }
    ) { innerPadding ->
        Row(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
        ) {
            if (isWideScreen) {
                NavigationRail(
                    containerColor = MaterialTheme.colorScheme.surface,
                    modifier = Modifier.fillMaxHeight()
                ) {
                    NAV_ITEMS.forEach { item ->
                        val selected = when (item.route) {
                            is LiveRoute -> currentDest?.hasRoute<LiveRoute>() == true
                            is TargetsRoute -> currentDest?.hasRoute<TargetsRoute>() == true
                            is CampaignsRoute -> currentDest?.hasRoute<CampaignsRoute>() == true
                            is LeadsRoute -> currentDest?.hasRoute<LeadsRoute>() == true
                            is SourcesRoute -> currentDest?.hasRoute<SourcesRoute>() == true
                            is SettingsRoute -> currentDest?.hasRoute<SettingsRoute>() == true
                            else -> false
                        }
                        NavigationRailItem(
                            selected = selected,
                            onClick = {
                                navController.navigate(item.route) {
                                    popUpTo(LiveRoute) { saveState = true }
                                    launchSingleTop = true
                                    restoreState = true
                                }
                            },
                            icon = {
                                Icon(
                                    imageVector = if (selected) item.selectedIcon else item.unselectedIcon,
                                    contentDescription = stringResource(item.labelRes)
                                )
                            },
                            label = { Text(stringResource(item.labelRes)) },
                            modifier = Modifier.testTag(item.tag)
                        )
                    }
                }
            }

            Box(
                modifier = Modifier.fillMaxSize(),
                contentAlignment = Alignment.TopCenter
            ) {
                val snap = uiState.snapshot
                if (snap == null) {
                    Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                        CircularProgressIndicator(color = MaterialTheme.colorScheme.primary)
                    }
                } else {
                    val goLive: () -> Unit = {
                        navController.navigate(LiveRoute) {
                            popUpTo(LiveRoute) { saveState = true }
                            launchSingleTop = true
                            restoreState = true
                        }
                    }
                    Column(modifier = Modifier.widthIn(max = 860.dp).fillMaxHeight()) {
                        NavHost(
                            navController = navController,
                            startDestination = LiveRoute,
                            modifier = Modifier.weight(1f)
                        ) {
                        composable<LiveRoute> {
                            LiveScreen(
                                state = liveState,
                                onSignIn = liveVm::signIn,
                                onPickWorkspace = liveVm::pickWorkspace,
                                onChangeWorkspace = liveVm::changeWorkspace,
                                onSelectRange = liveVm::selectRange,
                                onSelectCustomRange = liveVm::selectCustomRange,
                                onSelectBrand = liveVm::selectBrand,
                                onRefresh = liveVm::refresh,
                                onSignOut = liveVm::signOut
                            )
                        }
                        composable<TargetsRoute> {
                            TargetsScreen(
                                liveState = liveState,
                                onSelectMode = liveVm::selectTargetsMode,
                                onSelectCutoffDay = liveVm::selectTargetsCutoffDay,
                                onSelectBrand = liveVm::selectBrand,
                                onRefresh = { liveVm.loadTargets(silent = false) },
                                onSilentRefresh = { liveVm.loadTargets(silent = true) },
                                onOpenAskQlarity = { showAskSheet = true },
                                onOpenSources = {
                                    navController.navigate(SourcesRoute) {
                                        popUpTo(LiveRoute) { saveState = true }
                                        launchSingleTop = true
                                        restoreState = true
                                    }
                                }
                            )
                        }
                        composable<CampaignsRoute> {
                            CampaignsScreen(
                                uiState = uiState,
                                snapshot = snap,
                                liveState = liveState,
                                liveDashboard = liveState.data,
                                onOpenCampaignDrill = liveVm::openCampaignDrill,
                                onOpenAdsetDrill = liveVm::openAdsetDrill,
                                onDrillBack = liveVm::backFromDrill,
                                onDrillBackToCampaigns = liveVm::closeDrill,
                                onDrillBackToAdsets = {
                                    if (liveState.drillAdset != null) liveVm.backFromDrill()
                                },
                                onRetryDrill = liveVm::retryDrill,
                                onSaveAdRow = vm::saveAdRow,
                                onToggleExcluded = vm::toggleAdRowExcluded,
                                onDeleteAdRow = vm::deleteAdRow,
                                onGoLive = goLive
                            )
                        }
                        composable<LeadsRoute> {
                            LeadsScreen(
                                uiState = uiState,
                                snapshot = snap,
                                liveDashboard = liveState.data,
                                onSaveLead = vm::saveLead,
                                onUpdateLeadStatus = vm::updateLeadStatus,
                                onDeleteLead = vm::deleteLead,
                                onGoLive = goLive
                            )
                        }
                        composable<SourcesRoute> {
                            SourcesScreen(
                                uiState = uiState,
                                snapshot = snap,
                                liveState = liveState,
                                liveDashboard = liveState.data,
                                onSelectBrand = vm::selectBrand,
                                onSelectLiveRange = liveVm::selectRange,
                                onSelectLiveCustomRange = liveVm::selectCustomRange,
                                onSelectLiveBrand = liveVm::selectBrand,
                                onGoLive = goLive
                            )
                        }
                        composable<SettingsRoute> {
                            SettingsScreen(
                                uiState = uiState,
                                liveState = liveState,
                                onToggleDarkMode = vm::toggleDarkMode,
                                onSaveWorkspace = vm::saveWorkspaceSettings,
                                onSaveBrand = vm::saveBrand,
                                onDeleteBrand = vm::deleteBrand,
                                onToggleStatusSale = vm::toggleStatusSale,
                                onCycleStatusKind = vm::cycleStatusKind,
                                onClearLocalData = vm::clearLocalData,
                                onGoLive = goLive,
                                onSyncWorkspace = liveVm::syncAndCheckUpdate,
                                onCheckUpdate = liveVm::checkForUpdate,
                                onInstallUpdate = liveVm::installOrDownloadUpdate,
                                onCancelUpdateDownload = liveVm::cancelUpdateDownload,
                                onResumeFromSettings = liveVm::onResumeFromInstallPermission
                            )
                        }
                    }
                    }
                }
            }
        }
    }

    if (showAskSheet) {
        val hasData = liveState.data != null || uiState.adRows.isNotEmpty() || uiState.leads.isNotEmpty()
        AskQlaritySheet(
            messages = uiState.chatMessages,
            isThinking = uiState.isAiThinking,
            streamingText = uiState.streamingText,
            aiError = uiState.aiError,
            hasWorkspaceData = hasData,
            workspaceLabel = liveState.data?.workspaceName,
            onAsk = { q -> vm.askQlarity(q, liveState.data) },
            onGenerateDigest = { vm.generateMorningDigest(liveState.data) },
            onClearChat = vm::clearChat,
            onDismissError = vm::clearAiError,
            onDismiss = { showAskSheet = false }
        )
    }
}
