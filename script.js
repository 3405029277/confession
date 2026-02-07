// script.js - per-char typing (pure color) + lyrics sync
document.addEventListener('DOMContentLoaded', ()=>{
  const poemEl = document.getElementById('poem');
  const audio = document.getElementById('audio');
  const playBtn = document.getElementById('playBtn');
  const lyricsBox = document.getElementById('lyricsBox');
  const lyricsEl = document.getElementById('lyrics');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const lyricStatus = document.getElementById('lyricStatus');

  // lines: combined lyrical/confessional text (you can edit)
  const poemLines = [
    "你真的懂“唯一”的定义吗，不只是呼吸，",
    "而是那在日常里被你点亮的温柔光影；",
    "你真的希望厘清，那份不言的牵挂，",
    "我以余生为誓，愿为你守候每个清晨与黑夜。",
    "我真的爱你，句句不轻易，眼神里藏着海的深情，",
    "在颠沛与流离中，愿与你并肩，风雨共行；",
    "若问此生所依，便是你一笑在眉间，",
    "若问此心所向，唯有雨汐，是我唯一。"
  ];

  // Prepare poem container
  function preparePoem(lines){
    if(!poemEl) return [];
    poemEl.innerHTML = '';
    const containers = [];
    for(let i=0;i<lines.length;i++){
      const d = document.createElement('div');
      d.className = 'poem-line';
      poemEl.appendChild(d);
      containers.push(d);
    }
    return containers;
  }

  // Type per character with per-char span; use pure color (no gradient)
  async function typePerChar(lines, perChar = 70){
    if(reducedMotion){
      const containers = preparePoem(lines);
      containers.forEach((container, i)=>{
        container.textContent = lines[i];
        container.classList.add('visible');
      });
      return;
    }

    const containers = preparePoem(lines);
    for(let i=0;i<lines.length;i++){
      const text = lines[i];
      const container = containers[i];
      for(let c=0;c<text.length;c++){
        const ch = document.createElement('span');
        ch.textContent = text[c];
        ch.style.opacity = '0';
        ch.style.transform = 'translateY(8px)';
        ch.style.transition = 'opacity .18s ease, transform .18s ease';
        container.appendChild(ch);
        await new Promise(r=>setTimeout(r, 12));
        requestAnimationFrame(()=>{ ch.style.opacity = '1'; ch.style.transform = 'translateY(0)'; });
        await new Promise(r=>setTimeout(r, perChar));
      }
      container.classList.add('visible');
      await new Promise(r=>setTimeout(r, 300));
    }
  }

  // music source detect (avoid HEAD-only probing; some preview hosts block HEAD)
  async function detectMusic(){
    const candidates = ['./music.mp3', './music.flac', './告五人 - 唯一.flac'];

    const canLoad = (src)=> new Promise((resolve)=>{
      const onLoaded = ()=>{ cleanup(); resolve(true); };
      const onError = ()=>{ cleanup(); resolve(false); };
      const cleanup = ()=>{
        audio.removeEventListener('loadedmetadata', onLoaded);
        audio.removeEventListener('error', onError);
      };

      audio.addEventListener('loadedmetadata', onLoaded, { once: true });
      audio.addEventListener('error', onError, { once: true });
      audio.src = src;
      audio.load();
    });

    for(const src of candidates){
      try{
        const ok = await canLoad(src);
        if(ok){
          if(lyricStatus) lyricStatus.textContent = '音频已加载';
          return true;
        }
      }catch(e){
        // ignore and try next candidate
      }
    }

    audio.removeAttribute('src');
    audio.load();
    if(lyricStatus) lyricStatus.textContent = '未找到可播放音频';
    return false;
  }

  // parse LRC
  function parseLRC(text){
    const lines = text.split(/\r?\n/);
    const res = [];
    const timeRe = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g;
    for(const raw of lines){
      timeRe.lastIndex = 0;
      const textPart = raw.replace(timeRe, '').trim();
      let match;
      while((match = timeRe.exec(raw)) !== null){
        const mm = parseInt(match[1],10);
        const ss = parseInt(match[2],10);
        const ms = match[3] ? parseInt(match[3].padEnd(3,'0'),10) : 0;
        const t = mm*60*1000 + ss*1000 + ms;
        res.push({time: t, text: textPart});
      }
    }
    res.sort((a,b)=>a.time - b.time);
    return res;
  }

  let lrcLines = [];

  function formatTime(sec){
    if(!Number.isFinite(sec)) return '00:00';
    const total = Math.max(0, Math.floor(sec));
    const mm = String(Math.floor(total / 60)).padStart(2, '0');
    const ss = String(total % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  }

  function syncLyricsViewport(){
    if(!lyricsBox || !lyricsEl) return;
    const pad = Math.max(48, Math.floor(lyricsBox.clientHeight * 0.42));
    lyricsEl.style.paddingTop = `${pad}px`;
    lyricsEl.style.paddingBottom = `${pad}px`;
  }
  function renderLyrics(lines){
    if(!lyricsEl) return;
    lyricsEl.innerHTML = '';
    lines.forEach(ln=>{
      const d = document.createElement('div');
      d.className = 'line';
      d.dataset.time = ln.time;
      d.textContent = ln.text;
      lyricsEl.appendChild(d);
    });
    syncLyricsViewport();
    if(lyricsBox) lyricsBox.scrollTop = 0;
  }

  async function loadLyrics(){
    try{
      const r = await fetch('./lyrics.lrc');
      if(!r.ok){
        if(lyricStatus) lyricStatus.textContent = '歌词加载失败';
        return;
      }
      const txt = await r.text();
      lrcLines = parseLRC(txt);
      renderLyrics(lrcLines);
      if(lyricStatus) lyricStatus.textContent = lrcLines.length ? '歌词已对齐' : '暂无歌词';
    }catch(e){
      console.warn('no lyrics file');
      if(lyricStatus) lyricStatus.textContent = '未找到歌词文件';
    }
  }

  function findIndexByTime(ms){
    if(!lrcLines || !lrcLines.length) return -1;
    let lo = 0, hi = lrcLines.length - 1, ans = -1;
    while(lo <= hi){
      const mid = Math.floor((lo + hi) / 2);
      if(ms >= lrcLines[mid].time){ ans = mid; lo = mid + 1; } else { hi = mid - 1; }
    }
    return ans;
  }

  function centerElement(el, container){
    if(!el || !container) return;
    const top = el.offsetTop - container.clientHeight/2 + el.clientHeight/2;
    try{
      container.scrollTo({top, behavior: reducedMotion ? 'auto' : 'smooth'});
    } catch(e){
      container.scrollTop = top;
    }
  }

  let lastIndex = -1;
  let userInteracted = false, userTimeout = null;
  let autoScrolling = false;
  function attachUserPause(){
    if(!lyricsBox) return;
    const pauseAutoCenter = ()=>{
      userInteracted = true;
      clearTimeout(userTimeout);
      userTimeout = setTimeout(()=>{ userInteracted = false; }, 6000);
    };

    lyricsBox.addEventListener('wheel', pauseAutoCenter, {passive:true});
    lyricsBox.addEventListener('touchstart', pauseAutoCenter, {passive:true});
    lyricsBox.addEventListener('pointerdown', pauseAutoCenter, {passive:true});
    lyricsBox.addEventListener('scroll', ()=>{
      if(!autoScrolling) pauseAutoCenter();
    }, {passive:true});
  }
  attachUserPause();

  audio.addEventListener('timeupdate', ()=>{
    if(!lrcLines || !lrcLines.length) return;
    if(audio.paused) return;
    const cur = Math.floor(audio.currentTime * 1000);
    const idx = findIndexByTime(cur);
    if(idx === -1) return;
    if(idx !== lastIndex){
      lastIndex = idx;
      const nodes = lyricsEl.querySelectorAll('.line');
      nodes.forEach((n,i)=> n.classList.toggle('active', i === idx));
      if(!userInteracted && nodes[idx]){
        autoScrolling = true;
        centerElement(nodes[idx], lyricsBox);
        setTimeout(()=>{ autoScrolling = false; }, reducedMotion ? 0 : 200);
      }
    }
  });

  audio.addEventListener('play', ()=>{ lastIndex = -1; if(playBtn) playBtn.textContent='暂停'; });
  audio.addEventListener('pause', ()=>{ if(playBtn) playBtn.textContent='播放'; });
  audio.addEventListener('ended', ()=>{ if(playBtn) playBtn.textContent='播放'; });
  audio.addEventListener('loadedmetadata', ()=>{
    if(lyricStatus) lyricStatus.textContent = `00:00 / ${formatTime(audio.duration)}`;
  });
  audio.addEventListener('timeupdate', ()=>{
    if(lyricStatus && Number.isFinite(audio.duration)){
      lyricStatus.textContent = `${formatTime(audio.currentTime)} / ${formatTime(audio.duration)}`;
    }
  });

  if(playBtn){
    playBtn.addEventListener('click', async ()=>{
      try{
        if(!audio.src){
          alert('未检测到可播放音频，请确认已上传 music.mp3 / music.flac');
          return;
        }
        if(audio.paused){ await audio.play(); } else { audio.pause(); }
      }catch(e){ alert('播放失败：请先交互或确认音频文件已上传且格式受浏览器支持'); }
    });
  }

  // init
  detectMusic();
  loadLyrics();
  syncLyricsViewport();
  window.addEventListener('resize', syncLyricsViewport);
  // start typing after small delay
  setTimeout(()=>{ typePerChar(poemLines, 70); }, reducedMotion ? 50 : 480);
});
