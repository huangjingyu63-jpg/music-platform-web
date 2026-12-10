// 小越音乐：模拟音乐平台
// 歌曲的声音用 Web Audio 合成：每首歌存一段音符序列，播放时按顺序发声，
// 这样不用准备音频文件也能真的出声。每首歌的时长 = 音符个数 × 每拍秒数。

const SONGS = [
  { title: "晴天小调", artist: "阿越", notes: [523, 587, 659, 784, 659, 587, 523, 440, 523, 587, 659, 587, 523, 0, 440, 392] },
  { title: "夜跑节拍", artist: "节奏组", notes: [440, 440, 523, 440, 659, 659, 587, 523, 440, 440, 523, 587, 523, 440, 392, 0] },
  { title: "山间清泉", artist: "林间", notes: [659, 784, 880, 784, 659, 587, 659, 523, 587, 659, 784, 659, 587, 523, 0, 0] },
  { title: "城市灯火", artist: "夜行者", notes: [392, 440, 523, 587, 659, 587, 523, 440, 392, 440, 523, 440, 392, 330, 0, 0] },
  { title: "海边来信", artist: "潮汐", notes: [523, 659, 784, 659, 880, 784, 659, 587, 523, 587, 659, 587, 523, 440, 0, 0] },
  { title: "练习曲一号", artist: "阿越", notes: [523, 523, 587, 587, 659, 659, 587, 0, 523, 523, 587, 587, 523, 0, 0, 0] },
];

const BEAT = 0.42; // 每拍秒数
let currentIndex = -1;
let audioCtx = null;
let gainNode = null;
let timer = null;      // 推进播放进度的定时器
let startedAt = 0;     // 本次播放开始的时间戳（秒）
let pausedAt = 0;      // 暂停时已经播了多少秒
let playing = false;
let favorites = new Set(JSON.parse(localStorage.getItem("favorites") || "[]"));

const songListEl = document.getElementById("songList");

function songDuration(song) {
  return song.notes.length * BEAT;
}

function fmt(sec) {
  sec = Math.max(0, Math.floor(sec));
  return Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0");
}

// 把歌曲画到列表里；keyword 不为空时只显示匹配的
function renderList(keyword = "") {
  const kw = keyword.trim().toLowerCase();
  songListEl.innerHTML = "";
  let shown = 0;
  SONGS.forEach((song, i) => {
    if (kw && !song.title.toLowerCase().includes(kw) && !song.artist.toLowerCase().includes(kw)) return;
    shown++;
    const li = document.createElement("li");
    if (i === currentIndex) li.className = "playing";
    li.innerHTML = `<span class="idx">${i + 1}</span>
      <span class="title">${song.title}</span>
      <span class="artist">${song.artist}</span>
      <span class="artist">${fmt(songDuration(song))}</span>
      <button class="fav ${favorites.has(i) ? "on" : ""}" title="收藏">★</button>`;
    li.querySelector(".fav").addEventListener("click", (e) => {
      e.stopPropagation(); // 点星星只收藏，不触发播放
      favorites.has(i) ? favorites.delete(i) : favorites.add(i);
      localStorage.setItem("favorites", JSON.stringify([...favorites]));
      renderList(document.getElementById("searchInput").value);
    });
    li.addEventListener("click", () => playSong(i));
    songListEl.appendChild(li);
  });
  document.getElementById("emptyTip").classList.toggle("hidden", shown > 0);
}

// 播放一个音符：freq 为 0 表示休止拍
function playNote(freq, when) {
  if (!freq) return;
  const osc = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  osc.frequency.value = freq;
  osc.type = "sine";
  g.gain.setValueAtTime(0.0001, when);
  g.gain.exponentialRampToValueAtTime(0.5, when + 0.03);
  g.gain.exponentialRampToValueAtTime(0.0001, when + BEAT * 0.95);
  osc.connect(g).connect(gainNode);
  osc.start(when);
  osc.stop(when + BEAT);
}

function ensureAudio() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    gainNode = audioCtx.createGain();
    gainNode.gain.value = document.getElementById("volume").value / 100;
    gainNode.connect(audioCtx.destination);
  }
  if (audioCtx.state === "suspended") audioCtx.resume();
}

// 从 offset 秒处开始播第 index 首
function startFrom(index, offset) {
  ensureAudio();
  const song = SONGS[index];
  const startBeat = Math.floor(offset / BEAT);
  const t0 = audioCtx.currentTime + 0.05;
  for (let i = startBeat; i < song.notes.length; i++) {
    playNote(song.notes[i], t0 + (i - startBeat) * BEAT - (offset - startBeat * BEAT));
  }
  startedAt = audioCtx.currentTime - offset;
  playing = true;
  document.getElementById("playBtn").textContent = "⏸";
  clearInterval(timer);
  timer = setInterval(tick, 200);
  tick();
}

function tick() {
  const song = SONGS[currentIndex];
  if (!song) return;
  const pos = audioCtx.currentTime - startedAt;
  const dur = songDuration(song);
  document.getElementById("curTime").textContent = fmt(pos);
  document.getElementById("totalTime").textContent = fmt(dur);
  document.getElementById("progressFill").style.width = Math.min(100, (pos / dur) * 100) + "%";
  if (pos >= dur) nextSong(); // 播完自动下一首
}

function playSong(index) {
  currentIndex = index;
  pausedAt = 0;
  const song = SONGS[index];
  document.getElementById("nowTitle").textContent = song.title;
  document.getElementById("nowArtist").textContent = song.artist;
  renderList(document.getElementById("searchInput").value);
  startFrom(index, 0);
}

function pauseSong() {
  pausedAt = audioCtx.currentTime - startedAt;
  audioCtx.suspend(); // 挂起音频时钟，恢复时从原地继续
  playing = false;
  document.getElementById("playBtn").textContent = "▶";
  clearInterval(timer);
}

function resumeSong() {
  audioCtx.resume();
  startedAt = audioCtx.currentTime - pausedAt;
  playing = true;
  document.getElementById("playBtn").textContent = "⏸";
  timer = setInterval(tick, 200);
}

function nextSong() {
  playSong((currentIndex + 1) % SONGS.length);
}

function prevSong() {
  playSong((currentIndex - 1 + SONGS.length) % SONGS.length);
}

document.getElementById("playBtn").addEventListener("click", () => {
  if (currentIndex < 0) { playSong(0); return; }
  playing ? pauseSong() : resumeSong();
});
document.getElementById("nextBtn").addEventListener("click", nextSong);
document.getElementById("prevBtn").addEventListener("click", prevSong);
document.getElementById("volume").addEventListener("input", (e) => {
  if (gainNode) gainNode.gain.value = e.target.value / 100;
});
document.getElementById("searchInput").addEventListener("input", (e) => renderList(e.target.value));

// 登录弹窗与表单验证：用户名至少 3 个字符，密码至少 6 位
const modal = document.getElementById("loginModal");
document.getElementById("loginBtn").addEventListener("click", () => modal.classList.remove("hidden"));
document.getElementById("loginCancel").addEventListener("click", () => modal.classList.add("hidden"));
document.getElementById("loginForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const user = document.getElementById("loginUser").value.trim();
  const pass = document.getElementById("loginPass").value;
  const userErr = document.getElementById("userErr");
  const passErr = document.getElementById("passErr");
  userErr.textContent = user.length < 3 ? "用户名至少 3 个字符" : "";
  passErr.textContent = pass.length < 6 ? "密码至少 6 位" : "";
  if (userErr.textContent || passErr.textContent) return;
  document.getElementById("loginOk").textContent = "登录成功，欢迎 " + user;
  document.getElementById("loginBtn").textContent = user;
  setTimeout(() => modal.classList.add("hidden"), 600);
});

renderList();
