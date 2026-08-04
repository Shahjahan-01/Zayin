/* ==========================================================================
   ZenPulse Productivity Dashboard - Core JavaScript Engine
   ========================================================================== */

// --- Default State Structure (All unchecked by default) ---
const DEFAULT_STATE = {
    pomodoro: {
        workTime: 25 * 60,
        shortBreakTime: 5 * 60,
        longBreakTime: 15 * 60,
        mode: 'work', // 'work', 'shortBreak', 'longBreak'
        timeLeft: 25 * 60,
        isRunning: false,
        completedSessions: 0,
        totalFocusMinutes: 0
    },
    habits: [
        { id: 1, title: 'Olahraga 30 Menit', icon: 'fa-dumbbell', completedDates: [] },
        { id: 2, title: 'Membaca Buku', icon: 'fa-book-open', completedDates: [] },
        { id: 3, title: 'Minum 2L Air Putih', icon: 'fa-glass-water', completedDates: [] }
    ],
    tasks: [
        { id: 1, title: 'Rancang UI Dashboard', category: 'work', priority: 'high', completed: false },
        { id: 2, title: 'Jalan Santai Sore', category: 'health', priority: 'medium', completed: false },
        { id: 3, title: 'Belajar JavaScript ES6', category: 'personal', priority: 'medium', completed: false }
    ],
    weeklyFocus: [0, 0, 0, 0, 0, 0, 0] // Focus minutes per day
};

// State Store (Loaded from LocalStorage or Default)
let appState = loadState();

// Timer Interval Variable
let timerInterval = null;
let currentTaskFilter = 'all';

// Chart Instances
let habitChartInstance = null;
let weeklyChartInstance = null;

// --- Initialize App on DOM Load ---
document.addEventListener('DOMContentLoaded', () => {
    // UI Initializers
    updateClock();
    setInterval(updateClock, 1000);

    renderHabits();
    renderWeeklyMatrix();
    renderTasks();
    updateStatsSummary();

    initCharts();

    // Event Listeners for Modals
    document.getElementById('form-add-habit').addEventListener('submit', handleAddHabit);
    document.getElementById('form-add-task').addEventListener('submit', handleAddTask);

    // Initial Timer UI Render
    updateTimerDisplay();
});

// --- LocalStorage Helpers ---
function loadState() {
    const saved = localStorage.getItem('zenpulse_state');
    if (saved) {
        try { return JSON.parse(saved); } catch (e) { console.error('Error loading state', e); }
    }
    return JSON.parse(JSON.stringify(DEFAULT_STATE));
}

function saveState() {
    localStorage.setItem('zenpulse_state', JSON.stringify(appState));
    updateStatsSummary();
    updateCharts();
}

function resetAllData() {
    Swal.fire({
        title: 'Reset Semua Data?',
        text: 'Data habit, tugas, dan timer akan dikembalikan ke kondisi awal tanpa centang.',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#ef4444',
        cancelButtonColor: '#475569',
        confirmButtonText: 'Ya, Reset Data!',
        cancelButtonText: 'Batal',
        background: '#0f172a',
        color: '#ffffff'
    }).then((result) => {
        if (result.isConfirmed) {
            localStorage.removeItem('zenpulse_state');
            appState = JSON.parse(JSON.stringify(DEFAULT_STATE));
            saveState();
            Swal.fire({
                title: 'Data Berhasil Direset!',
                text: 'Dashboard Anda telah dibersihkan.',
                icon: 'success',
                timer: 1500,
                showConfirmButton: false,
                background: '#0f172a',
                color: '#ffffff'
            }).then(() => {
                location.reload();
            });
        }
    });
}

function getTodayString() {
    const today = new Date();
    return today.toISOString().split('T')[0]; // YYYY-MM-DD
}

// --- Digital Clock & Header ---
function updateClock() {
    const now = new Date();
    const timeStr = now.toLocaleTimeString('id-ID', { hour12: false });
    const dateStr = now.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

    const clockElem = document.getElementById('digital-clock');
    const dateElem = document.getElementById('current-date-display');

    if (clockElem) clockElem.textContent = timeStr;
    if (dateElem) dateElem.textContent = dateStr;
}

// --- Pomodoro Focus Timer ---
function setPomodoroMode(mode) {
    if (appState.pomodoro.isRunning) pauseTimer();
    
    appState.pomodoro.mode = mode;
    if (mode === 'work') appState.pomodoro.timeLeft = appState.pomodoro.workTime;
    else if (mode === 'shortBreak') appState.pomodoro.timeLeft = appState.pomodoro.shortBreakTime;
    else if (mode === 'longBreak') appState.pomodoro.timeLeft = appState.pomodoro.longBreakTime;

    // Update Pills UI
    const modeButtons = document.querySelectorAll('#pomo-modes .nav-link');
    modeButtons.forEach((btn) => btn.classList.remove('active'));
    
    const activeIndex = mode === 'work' ? 0 : mode === 'shortBreak' ? 1 : 2;
    if (modeButtons[activeIndex]) modeButtons[activeIndex].classList.add('active');

    // Update Status Badge
    const badge = document.getElementById('timer-status-badge');
    if (badge) {
        badge.textContent = mode === 'work' ? 'Sesi Fokus' : mode === 'shortBreak' ? 'Istirahat Pendek' : 'Istirahat Panjang';
    }

    updateTimerDisplay();
}

function updateTimerDisplay() {
    const minutes = Math.floor(appState.pomodoro.timeLeft / 60);
    const seconds = appState.pomodoro.timeLeft % 60;
    const timeFormatted = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;

    const timerElem = document.getElementById('timer-time');
    if (timerElem) timerElem.textContent = timeFormatted;

    // Update Progress Circle (Circle Circumference = 2 * PI * r = 2 * 3.14159 * 88 ≈ 553)
    const maxTime = appState.pomodoro.mode === 'work' ? appState.pomodoro.workTime :
                    appState.pomodoro.mode === 'shortBreak' ? appState.pomodoro.shortBreakTime : appState.pomodoro.longBreakTime;
    
    const progressPercent = (maxTime - appState.pomodoro.timeLeft) / maxTime;
    const strokeDashoffset = 553 - (progressPercent * 553);

    const progressCircle = document.getElementById('timer-progress');
    if (progressCircle) {
        progressCircle.style.strokeDashoffset = strokeDashoffset;
    }
}

function toggleTimer() {
    if (appState.pomodoro.isRunning) {
        pauseTimer();
    } else {
        startTimer();
    }
}

function startTimer() {
    appState.pomodoro.isRunning = true;
    const btnToggle = document.getElementById('btn-timer-toggle');
    if (btnToggle) btnToggle.innerHTML = '<i class="fa-solid fa-pause"></i>';

    timerInterval = setInterval(() => {
        if (appState.pomodoro.timeLeft > 0) {
            appState.pomodoro.timeLeft--;
            updateTimerDisplay();
        } else {
            handleTimerComplete();
        }
    }, 1000);
}

function pauseTimer() {
    appState.pomodoro.isRunning = false;
    clearInterval(timerInterval);
    const btnToggle = document.getElementById('btn-timer-toggle');
    if (btnToggle) btnToggle.innerHTML = '<i class="fa-solid fa-play"></i>';
}

function resetTimer() {
    pauseTimer();
    setPomodoroMode(appState.pomodoro.mode);
}

function handleTimerComplete() {
    pauseTimer();
    playBeepSound();

    if (appState.pomodoro.mode === 'work') {
        appState.pomodoro.completedSessions++;
        appState.pomodoro.totalFocusMinutes += 25;
        saveState();
        
        Swal.fire({
            title: '🎉 Sesi Fokus Selesai!',
            text: 'Kerja bagus! Waktunya istirahat sejenak.',
            icon: 'success',
            confirmButtonText: 'Mulai Istirahat',
            confirmButtonColor: '#8b5cf6',
            background: '#0f172a',
            color: '#ffffff'
        }).then(() => {
            setPomodoroMode('shortBreak');
        });
    } else {
        Swal.fire({
            title: '🔔 Istirahat Selesai!',
            text: 'Waktunya kembali fokus mengerjakan tugas Anda.',
            icon: 'info',
            confirmButtonText: 'Mulai Sesi Fokus',
            confirmButtonColor: '#6366f1',
            background: '#0f172a',
            color: '#ffffff'
        }).then(() => {
            setPomodoroMode('work');
        });
    }
}

// Web Audio API Beep Notification
function playBeepSound() {
    try {
        const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(587.33, audioCtx.currentTime); // D5 note
        gain.gain.setValueAtTime(0.3, audioCtx.currentTime);

        osc.connect(gain);
        gain.connect(audioCtx.destination);

        osc.start();
        osc.stop(audioCtx.currentTime + 0.8);
    } catch (e) {
        console.log('Audio Context Error:', e);
    }
}

// --- Habit Tracker Engine ---
function renderHabits() {
    const container = document.getElementById('habit-list-container');
    if (!container) return;

    container.innerHTML = '';
    const todayStr = getTodayString();

    if (appState.habits.length === 0) {
        container.innerHTML = `<div class="text-center text-muted py-3">Belum ada habit. Klik "+ Habit Baru" untuk menambah.</div>`;
        return;
    }

    appState.habits.forEach((habit) => {
        const isDoneToday = habit.completedDates.includes(todayStr);

        const habitCard = document.createElement('div');
        habitCard.className = 'habit-item d-flex align-items-center justify-content-between';
        habitCard.innerHTML = `
            <div class="d-flex align-items-center gap-3">
                <div class="habit-checkbox ${isDoneToday ? 'checked' : ''}" onclick="toggleHabitToday(${habit.id})">
                    ${isDoneToday ? '<i class="fa-solid fa-check fs-7"></i>' : ''}
                </div>
                <div class="d-flex align-items-center gap-2">
                    <i class="fa-solid ${habit.icon} text-accent"></i>
                    <span class="fw-medium ${isDoneToday ? 'text-decoration-line-through text-muted' : ''}">${escapeHtml(habit.title)}</span>
                </div>
            </div>
            <div class="d-flex align-items-center gap-2">
                <span class="badge bg-dark border border-secondary text-muted rounded-pill px-2 py-1 fs-8">
                    🔥 ${habit.completedDates.length} Hari
                </span>
                <button class="btn btn-link text-muted p-0 ms-1" onclick="deleteHabit(${habit.id})">
                    <i class="fa-solid fa-trash-can fs-7"></i>
                </button>
            </div>
        `;
        container.appendChild(habitCard);
    });

    renderWeeklyMatrix();
}

function toggleHabitToday(habitId) {
    const habit = appState.habits.find(h => h.id === habitId);
    if (!habit) return;

    const todayStr = getTodayString();
    const index = habit.completedDates.indexOf(todayStr);

    if (index > -1) {
        habit.completedDates.splice(index, 1);
    } else {
        habit.completedDates.push(todayStr);
        // Toast Notification for Habit Check-off
        Swal.fire({
            toast: true,
            position: 'top-end',
            icon: 'success',
            title: `Habit "${habit.title}" Tercentang!`,
            showConfirmButton: false,
            timer: 2000,
            timerProgressBar: true,
            background: '#1e293b',
            color: '#ffffff'
        });
    }

    saveState();
    renderHabits();
}

function handleAddHabit(e) {
    e.preventDefault();
    const titleInput = document.getElementById('input-habit-title');
    const iconInput = document.getElementById('input-habit-icon');

    if (!titleInput.value.trim()) return;

    const newHabit = {
        id: Date.now(),
        title: titleInput.value.trim(),
        icon: iconInput.value,
        completedDates: []
    };

    appState.habits.push(newHabit);
    saveState();
    renderHabits();

    // Reset Form & Close Modal
    titleInput.value = '';
    const modalElem = document.getElementById('addHabitModal');
    const modal = bootstrap.Modal.getInstance(modalElem);
    if (modal) modal.hide();

    Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'success',
        title: 'Habit Baru Berhasil Ditambahkan!',
        showConfirmButton: false,
        timer: 2000,
        background: '#1e293b',
        color: '#ffffff'
    });
}

function deleteHabit(habitId) {
    const habit = appState.habits.find(h => h.id === habitId);
    if (!habit) return;

    Swal.fire({
        title: `Hapus Habit "${habit.title}"?`,
        text: 'Riwayat habit ini akan dihapus permanen.',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#ef4444',
        cancelButtonColor: '#475569',
        confirmButtonText: 'Ya, Hapus',
        cancelButtonText: 'Batal',
        background: '#0f172a',
        color: '#ffffff'
    }).then((result) => {
        if (result.isConfirmed) {
            appState.habits = appState.habits.filter(h => h.id !== habitId);
            saveState();
            renderHabits();
            
            Swal.fire({
                toast: true,
                position: 'top-end',
                icon: 'info',
                title: 'Habit Berhasil Dihapus',
                showConfirmButton: false,
                timer: 2000,
                background: '#1e293b',
                color: '#ffffff'
            });
        }
    });
}

// --- Weekly Habit Matrix View ---
function renderWeeklyMatrix() {
    const headerRow = document.getElementById('matrix-header-row');
    const bodyRows = document.getElementById('matrix-body-rows');
    if (!headerRow || !bodyRows) return;

    const days = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
    const today = new Date();
    
    // Generate last 7 days dates array
    const dateList = [];
    for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(today.getDate() - i);
        dateList.push({
            dateStr: d.toISOString().split('T')[0],
            dayLabel: days[(d.getDay() + 6) % 7]
        });
    }

    // Render Headers
    headerRow.innerHTML = `<th class="text-start ps-2">Habit</th>` + 
        dateList.map(d => `<th>${d.dayLabel}</th>`).join('');

    // Render Rows
    bodyRows.innerHTML = '';
    appState.habits.forEach(habit => {
        const tr = document.createElement('tr');
        let cellsHtml = `<td class="text-start ps-2 text-truncate" style="max-width: 120px;" fw-medium">${escapeHtml(habit.title)}</td>`;
        
        dateList.forEach(d => {
            const isDone = habit.completedDates.includes(d.dateStr);
            cellsHtml += `
                <td>
                    <span class="matrix-cell ${isDone ? 'done' : ''}">
                        ${isDone ? '✓' : ''}
                    </span>
                </td>
            `;
        });

        tr.innerHTML = cellsHtml;
        bodyRows.appendChild(tr);
    });
}

// --- Task Planner Engine ---
function renderTasks() {
    const container = document.getElementById('task-list-container');
    if (!container) return;

    container.innerHTML = '';

    const filteredTasks = appState.tasks.filter(t => {
        if (currentTaskFilter === 'all') return true;
        return t.category === currentTaskFilter;
    });

    if (filteredTasks.length === 0) {
        container.innerHTML = `<div class="text-center text-muted py-4">Tidak ada tugas pada kategori ini.</div>`;
        return;
    }

    filteredTasks.forEach(task => {
        const priorityClass = `priority-${task.priority}`;
        const categoryIcon = task.category === 'work' ? '💼' : task.category === 'personal' ? '🏠' : '🥗';

        const taskElem = document.createElement('div');
        taskElem.className = `task-item ${priorityClass} ${task.completed ? 'completed' : ''} d-flex align-items-center justify-content-between`;
        taskElem.innerHTML = `
            <div class="d-flex align-items-center gap-3">
                <input type="checkbox" class="form-check-input glass-input cursor-pointer" ${task.completed ? 'checked' : ''} onchange="toggleTask(${task.id})">
                <div>
                    <div class="fw-medium">${escapeHtml(task.title)}</div>
                    <small class="text-muted">${categoryIcon} ${task.category.toUpperCase()} • ${task.priority.toUpperCase()}</small>
                </div>
            </div>
            <button class="btn btn-link text-muted p-0 ms-2" onclick="deleteTask(${task.id})">
                <i class="fa-solid fa-xmark fs-6"></i>
            </button>
        `;
        container.appendChild(taskElem);
    });
}

function filterTasks(category) {
    currentTaskFilter = category;
    const filterBtns = document.querySelectorAll('#task-filters .btn-filter');
    filterBtns.forEach(btn => btn.classList.remove('active'));
    
    event.target.classList.add('active');
    renderTasks();
}

function toggleTask(taskId) {
    const task = appState.tasks.find(t => t.id === taskId);
    if (task) {
        task.completed = !task.completed;
        saveState();
        renderTasks();

        if (task.completed) {
            Swal.fire({
                toast: true,
                position: 'top-end',
                icon: 'success',
                title: 'Tugas Selesai! 🎉',
                showConfirmButton: false,
                timer: 1500,
                background: '#1e293b',
                color: '#ffffff'
            });
        }
    }
}

function handleAddTask(e) {
    e.preventDefault();
    const titleInput = document.getElementById('input-task-title');
    const categoryInput = document.getElementById('input-task-category');
    const priorityInput = document.getElementById('input-task-priority');

    if (!titleInput.value.trim()) return;

    const newTask = {
        id: Date.now(),
        title: titleInput.value.trim(),
        category: categoryInput.value,
        priority: priorityInput.value,
        completed: false
    };

    appState.tasks.push(newTask);
    saveState();
    renderTasks();

    titleInput.value = '';
    const modalElem = document.getElementById('addTaskModal');
    const modal = bootstrap.Modal.getInstance(modalElem);
    if (modal) modal.hide();

    Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'success',
        title: 'Tugas Baru Ditambahkan!',
        showConfirmButton: false,
        timer: 2000,
        background: '#1e293b',
        color: '#ffffff'
    });
}

function deleteTask(taskId) {
    appState.tasks = appState.tasks.filter(t => t.id !== taskId);
    saveState();
    renderTasks();

    Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'info',
        title: 'Tugas Dihapus',
        showConfirmButton: false,
        timer: 1500,
        background: '#1e293b',
        color: '#ffffff'
    });
}

// --- Summary Stats Update ---
function updateStatsSummary() {
    const todayStr = getTodayString();
    
    // Tasks done summary
    const doneTasks = appState.tasks.filter(t => t.completed).length;
    const totalTasks = appState.tasks.length;
    const taskDoneElem = document.getElementById('stat-tasks-done');
    if (taskDoneElem) taskDoneElem.textContent = `${doneTasks}/${totalTasks}`;

    // Habit consistency streak
    const doneHabitsToday = appState.habits.filter(h => h.completedDates.includes(todayStr)).length;
    const habitPercent = appState.habits.length > 0 ? Math.round((doneHabitsToday / appState.habits.length) * 100) : 0;
    const streakElem = document.getElementById('stat-habit-streak');
    if (streakElem) streakElem.textContent = `${habitPercent}%`;

    // Total focus time
    const focusElem = document.getElementById('stat-focus-time');
    if (focusElem) focusElem.innerHTML = `${appState.pomodoro.totalFocusMinutes} <span class="fs-6">menit</span>`;

    // Productivity score (Composite calculation)
    const taskScore = totalTasks > 0 ? (doneTasks / totalTasks) * 50 : 0;
    const habitScore = habitPercent * 0.5;
    const prodScore = Math.min(100, Math.round(taskScore + habitScore));
    
    const prodElem = document.getElementById('stat-productivity-score');
    if (prodElem) prodElem.textContent = `${prodScore}%`;
}

// --- Chart.js Visual Analytics Engine ---
function initCharts() {
    const doughnutCtx = document.getElementById('habitDoughnutChart');
    const barCtx = document.getElementById('weeklyBarChart');

    if (doughnutCtx) {
        habitChartInstance = new Chart(doughnutCtx, {
            type: 'doughnut',
            data: getHabitChartData(),
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false }
                },
                cutout: '75%'
            }
        });
    }

    if (barCtx) {
        weeklyChartInstance = new Chart(barCtx, {
            type: 'bar',
            data: {
                labels: ['M', 'T', 'W', 'T', 'F', 'S', 'S'],
                datasets: [{
                    label: 'Fokus (Min)',
                    data: appState.weeklyFocus,
                    backgroundColor: 'rgba(129, 140, 248, 0.6)',
                    borderRadius: 6,
                    hoverBackgroundColor: '#a855f7'
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                    x: { grid: { display: false }, ticks: { color: '#cbd5e1' } },
                    y: { grid: { color: 'rgba(255, 255, 255, 0.08)' }, ticks: { color: '#cbd5e1' } }
                }
            }
        });
    }
}

function getHabitChartData() {
    const todayStr = getTodayString();
    const doneCount = appState.habits.filter(h => h.completedDates.includes(todayStr)).length;
    const pendingCount = appState.habits.length - doneCount;

    return {
        labels: ['Selesai', 'Belum'],
        datasets: [{
            data: [doneCount, pendingCount > 0 ? pendingCount : (doneCount === 0 ? 1 : 0)],
            backgroundColor: ['#34d399', 'rgba(255, 255, 255, 0.12)'],
            borderWidth: 0
        }]
    };
}

function updateCharts() {
    if (habitChartInstance) {
        habitChartInstance.data = getHabitChartData();
        habitChartInstance.update();
    }
}

// Security Helper
function escapeHtml(str) {
    return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
}
