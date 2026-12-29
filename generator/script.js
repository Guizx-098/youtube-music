const MAX_SONGS = 20;

const mp3Input = document.getElementById("mp3Input");
const zipInput = document.getElementById("zipInput");
const songList = document.getElementById("songList");
const emptyState = document.getElementById("emptyState");
const counter = document.getElementById("counter");
const clearAll = document.getElementById("clearAll");
const progressArea = document.getElementById("progressArea");
const progressBar = document.getElementById("progressBar");
const progressText = document.getElementById("progressText");

let songs = [];
let nextId = 1;

document.getElementById("selectMp3").addEventListener("click", () => {
  mp3Input.click();
});

document.getElementById("selectZip").addEventListener("click", () => {
  zipInput.click();
});

mp3Input.addEventListener("change", async () => {
  const files = Array.from(mp3Input.files || []);
  await addFiles(files);
  mp3Input.value = "";
});

zipInput.addEventListener("change", async () => {
  const file = zipInput.files?.[0];
  if (file) await importZip(file);
  zipInput.value = "";
});

clearAll.addEventListener("click", () => {
  songs.forEach(song => URL.revokeObjectURL(song.url));
  songs = [];
  render();
});

function cleanTitle(filename) {
  return filename
    .replace(/\.[^.]+$/, "")
    .replace(/[_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function showProgress(current, total, message) {
  progressArea.hidden = false;
  progressBar.style.width = total ? `${(current / total) * 100}%` : "0%";
  progressText.textContent = message;
}

function hideProgress() {
  progressArea.hidden = true;
  progressBar.style.width = "0%";
}

function readDuration(file) {
  return new Promise(resolve => {
    const url = URL.createObjectURL(file);
    const audio = new Audio();

    const finish = duration => {
      audio.removeAttribute("src");
      audio.load();
      resolve({ url, duration });
    };

    audio.preload = "metadata";
    audio.onloadedmetadata = () => {
      finish(Number.isFinite(audio.duration) ? audio.duration : 0);
    };
    audio.onerror = () => finish(0);
    audio.src = url;
  });
}

function formatDuration(seconds) {
  if (!seconds || !Number.isFinite(seconds)) return "--:--";
  const minutes = Math.floor(seconds / 60);
  const remaining = Math.floor(seconds % 60);
  return `${minutes}:${String(remaining).padStart(2, "0")}`;
}

async function addFiles(files) {
  const validFiles = files.filter(file =>
    file.name.toLowerCase().endsWith(".mp3") ||
    file.type === "audio/mpeg"
  );

  const ignored = files.length - validFiles.length;
  const available = MAX_SONGS - songs.length;
  const selected = validFiles.slice(0, available);

  if (ignored > 0) {
    alert(`${ignored} arquivo(s) ignorado(s): somente MP3 é aceito.`);
  }

  if (validFiles.length > available) {
    alert(`O limite é de ${MAX_SONGS} músicas. Foram adicionadas apenas ${available}.`);
  }

  if (!selected.length) {
    if (songs.length >= MAX_SONGS) {
      alert("Você já atingiu o limite de 20 músicas.");
    } else if (!validFiles.length) {
      alert("Nenhum arquivo MP3 válido foi encontrado.");
    }
    return;
  }

  showProgress(0, selected.length, "Preparando músicas...");

  for (let i = 0; i < selected.length; i++) {
    const file = selected[i];
    const result = await readDuration(file);

    songs.push({
      id: nextId++,
      file,
      url: result.url,
      title: cleanTitle(file.name),
      artist: "Artista não identificado",
      duration: result.duration
    });

    showProgress(i + 1, selected.length, `Carregando ${i + 1} de ${selected.length}...`);
    render();
  }

  hideProgress();
  render();
}

async function importZip(file) {
  if (!window.JSZip) {
    alert("Não foi possível carregar o leitor de ZIP. Verifique sua conexão e tente novamente.");
    return;
  }

  showProgress(0, 1, "Abrindo arquivo ZIP...");

  try {
    const zip = await JSZip.loadAsync(file);
    const entries = Object.values(zip.files)
      .filter(entry =>
        !entry.dir &&
        entry.name.toLowerCase().endsWith(".mp3") &&
        !entry.name.split("/").some(part => part.startsWith("."))
      )
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

    if (!entries.length) {
      hideProgress();
      alert("Não encontramos arquivos MP3 dentro desse ZIP.");
      return;
    }

    const available = MAX_SONGS - songs.length;
    const selected = entries.slice(0, available);

    if (entries.length > available) {
      alert(`O ZIP contém ${entries.length} MP3, mas só há ${available} espaço(s). Os primeiros ${available} serão importados.`);
    }

    if (!selected.length) {
      hideProgress();
      alert("Você já atingiu o limite de 20 músicas.");
      return;
    }

    for (let i = 0; i < selected.length; i++) {
      const entry = selected[i];
      showProgress(i, selected.length, `Extraindo ${i + 1} de ${selected.length}...`);

      const blob = await entry.async("blob");
      const filename = entry.name.split("/").pop();

      const mp3 = new File([blob], filename, {
        type: "audio/mpeg",
        lastModified: Date.now()
      });

      await addFiles([mp3]);
    }

    hideProgress();
    alert(`${selected.length} música(s) importada(s) do ZIP.`);
  } catch (error) {
    console.error(error);
    hideProgress();
    alert("Não foi possível abrir esse ZIP. Confira se o arquivo está válido.");
  }
}

function render() {
  counter.textContent = `${songs.length} de ${MAX_SONGS} músicas`;
  emptyState.hidden = songs.length > 0;
  clearAll.disabled = songs.length === 0;

  songList.replaceChildren();

  songs.forEach((song, index) => {
    const row = document.createElement("div");
    row.className = "song";

    const number = document.createElement("span");
    number.className = "song-number";
    number.textContent = String(index + 1).padStart(2, "0");

    const info = document.createElement("div");
    info.className = "song-info";

    const title = document.createElement("strong");
    title.textContent = song.title;

    const artist = document.createElement("small");
    artist.textContent = song.artist;

    info.append(title, artist);

    const duration = document.createElement("span");
    duration.className = "song-duration";
    duration.textContent = formatDuration(song.duration);

    const remove = document.createElement("button");
    remove.className = "remove-song";
    remove.type = "button";
    remove.textContent = "×";
    remove.setAttribute("aria-label", `Remover ${song.title}`);
    remove.addEventListener("click", () => {
      URL.revokeObjectURL(song.url);
      songs = songs.filter(item => item.id !== song.id);
      render();
    });

    row.append(number, info, duration, remove);
    songList.append(row);
  });
}

render();
