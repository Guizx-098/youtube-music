const fileInput = document.getElementById("fileInput");
const selectFiles = document.getElementById("selectFiles");
const songList = document.getElementById("songList");
const emptyState = document.getElementById("emptyState");
const counter = document.getElementById("counter");
const clearAll = document.getElementById("clearAll");

const progressArea = document.getElementById("progressArea");
const progressBar = document.getElementById("progressBar");
const progressText = document.getElementById("progressText");

const generateButton = document.getElementById("generatePack");
const generationArea = document.getElementById("generationArea");
const generationBar = document.getElementById("generationBar");
const generationStatus = document.getElementById("generationStatus");

let songs = [];
let nextId = 1;
let isGenerating = false;
let ffmpegInstance = null;
let ffmpegLoading = null;

selectFiles.addEventListener("click", () => {
  if (!isGenerating) fileInput.click();
});

fileInput.addEventListener("change", async () => {
  const files = Array.from(fileInput.files || []);

  for (const file of files) {
    const name = file.name.toLowerCase();

    if (name.endsWith(".zip")) {
      await importZip(file);
    } else if (name.endsWith(".mp3") || file.type === "audio/mpeg") {
      await addFiles([file]);
    } else {
      alert(`Formato não aceito: ${file.name}`);
    }
  }

  fileInput.value = "";
});

clearAll.addEventListener("click", () => {
  if (isGenerating) return;

  songs.forEach(song => URL.revokeObjectURL(song.url));
  songs = [];
  render();
});

generateButton.addEventListener("click", generatePack);

function cleanTitle(filename) {
  return filename
    .replace(/\.[^.]+$/, "")
    .replace(/[_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function showProgress(current, total, message) {
  progressArea.hidden = false;
  progressBar.style.width = total
    ? `${(current / total) * 100}%`
    : "0%";
  progressText.textContent = message;
}

function hideProgress() {
  progressArea.hidden = true;
  progressBar.style.width = "0%";
}

function setGenerationProgress(percent, message) {
  generationArea.hidden = false;
  generationBar.style.width = `${Math.max(0, Math.min(100, percent))}%`;
  generationStatus.textContent = message;
}

function readDuration(file) {
  return new Promise(resolve => {
    const url = URL.createObjectURL(file);
    const audio = new Audio();

    const finish = duration => {
      audio.onloadedmetadata = null;
      audio.onerror = null;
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

  if (!validFiles.length) {
    alert("Nenhum arquivo MP3 válido foi encontrado.");
    return;
  }

  showProgress(0, validFiles.length, "Preparando músicas...");

  for (let i = 0; i < validFiles.length; i++) {
    const file = validFiles[i];

    try {
      const result = await readDuration(file);

      songs.push({
        id: nextId++,
        file,
        url: result.url,
        title: cleanTitle(file.name),
        artist: "Artista não identificado",
        duration: result.duration
      });
    } catch (error) {
      console.error("Erro ao ler música:", file.name, error);
    }

    showProgress(
      i + 1,
      validFiles.length,
      `Lendo música ${i + 1} de ${validFiles.length}...`
    );

    render();
  }

  hideProgress();
  render();
}

async function importZip(file) {
  if (!window.JSZip) {
    alert("Não foi possível carregar o leitor de ZIP. Verifique sua conexão.");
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
      .sort((a, b) =>
        a.name.localeCompare(
          b.name,
          undefined,
          { numeric: true, sensitivity: "base" }
        )
      );

    if (!entries.length) {
      hideProgress();
      alert("Não encontramos arquivos MP3 dentro desse ZIP.");
      return;
    }

    const mp3Files = [];

    for (let i = 0; i < entries.length; i++) {
      showProgress(
        i,
        entries.length,
        `Extraindo música ${i + 1} de ${entries.length}...`
      );

      const blob = await entries[i].async("blob");
      const filename = entries[i].name.split("/").pop();

      mp3Files.push(
        new File([blob], filename, {
          type: "audio/mpeg",
          lastModified: Date.now()
        })
      );
    }

    await addFiles(mp3Files);
    alert(`${mp3Files.length} música(s) extraída(s) do ZIP.`);
  } catch (error) {
    console.error("Erro ao importar ZIP:", error);
    hideProgress();
    alert("Não foi possível abrir esse ZIP. Confira se o arquivo está válido.");
  }
}

function render() {
  counter.textContent = `${songs.length} música(s) selecionada(s)`;
  emptyState.hidden = songs.length > 0;

  clearAll.disabled = songs.length === 0 || isGenerating;
  generateButton.disabled = songs.length === 0 || isGenerating;
  selectFiles.disabled = isGenerating;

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
    remove.disabled = isGenerating;
    remove.setAttribute("aria-label", `Remover ${song.title}`);

    remove.addEventListener("click", () => {
      if (isGenerating) return;

      URL.revokeObjectURL(song.url);
      songs = songs.filter(item => item.id !== song.id);
      render();
    });

    row.append(number, info, duration, remove);
    songList.append(row);
  });
}

async function getFFmpeg() {
  if (ffmpegInstance) return ffmpegInstance;
  if (ffmpegLoading) return ffmpegLoading;

  ffmpegLoading = (async () => {
    if (!window.FFmpegWASM || !window.FFmpegWASM.FFmpeg) {
      throw new Error("Biblioteca FFmpeg não encontrada no navegador.");
    }

    const ffmpeg = new window.FFmpegWASM.FFmpeg();

    ffmpeg.on("log", ({ message }) => {
      console.log("[FFmpeg]", message);
    });

    ffmpeg.on("progress", ({ progress }) => {
      if (isGenerating && Number.isFinite(progress)) {
        generationStatus.textContent =
          `Convertendo áudio... ${Math.round(progress * 100)}%`;
      }
    });

    generationStatus.textContent = "Inicializando FFmpeg...";
    await new Promise(resolve => setTimeout(resolve, 300));

    console.log("[Gerador] Iniciando carregamento do FFmpeg...");

    await ffmpeg.load({
      coreURL: new URL(
        "vendor/ffmpeg/ffmpeg-core.js",
        document.baseURI
      ).href,
      wasmURL: new URL(
        "vendor/ffmpeg/ffmpeg-core.wasm",
        document.baseURI
      ).href
    });

    console.log("[Gerador] FFmpeg carregado com sucesso.");
    generationStatus.textContent = "FFmpeg carregado! Preparando músicas...";

    ffmpegInstance = ffmpeg;
    return ffmpeg;
  })();

  try {
    return await ffmpegLoading;
  } catch (error) {
    ffmpegLoading = null;
    throw error;
  }
}

function makePlayerControls(count) {
  return Array.from({ length: count }, (_, index) => {
    const number = index + 1;

    return {
      [`song${number}@phone_play_sounds.row`]: {
        "$track_index": number,
        "$track_binding": `track_state_${number}`,
        "$name1": `1name.music.${number}`,
        "$name2": `2name.music.${number}`,
        "$name3": `3name.music.${number}`,
        "$name4": `4name.music.${number}`,
        "$button_content": `phone_play_sounds.play_icon_${number}`,
        "$song": `phone.music.${number}`
      }
    };
  });
}

function makeSoundDefinitions(original, count) {
  const result = {};

  for (const [key, value] of Object.entries(original)) {
    if (!/^phone\.music\.\d+$/.test(key)) {
      result[key] = value;
    }
  }

  for (let i = 1; i <= count; i++) {
    result[`phone.music.${i}`] = {
      category: "ui",
      sounds: [
        {
          name: `sounds/phone/music/music_${i}`,
          load_on_low_memory: true,
          stream: true
        }
      ]
    };
  }

  return result;
}

function makeSoundsUI(original, count) {
  const result = {};

  for (const [key, value] of Object.entries(original)) {
    if (!/^play_icon_\d+$/.test(key)) {
      result[key] = JSON.parse(
        JSON.stringify(value).replace(/Играет/g, "Reproduzindo")
      );
    }
  }

  result.play_visual = {
    type: "label",
    text: "▶",
    color: [1.00, 0.22, 0.26],
    font_scale_factor: 1.3,
    text_alignment: "center",
    anchor_from: "center",
    anchor_to: "center",
    size: ["100%", "100%"],
    layer: 3,
    shadow: true
  };

  const toggleEntry = result.play_toggle?.controls?.find(control =>
    Object.keys(control).some(key => key.endsWith("@common.toggle"))
  );

  if (!toggleEntry) {
    throw new Error("Não encontramos o botão de reprodução.");
  }

  const toggleKey = Object.keys(toggleEntry).find(key =>
    key.endsWith("@common.toggle")
  );

  const toggle = toggleEntry[toggleKey];

  toggle.$unchecked_control = "phone_play_sounds.play_visual";
  toggle.$unchecked_hover_control = "phone_play_sounds.play_visual";
  toggle.$checked_control = "phone_play_sounds.evoker_stop_visual";
  toggle.$checked_hover_control = "phone_play_sounds.evoker_stop_visual";

  const content = result.row?.controls?.find(control => control.content)?.content;
  const firstColumn = content?.controls?.find(control => control["1"])?.["1"];

  if (!firstColumn?.controls) {
    throw new Error("Não encontramos a coluna dos ícones das músicas.");
  }

  firstColumn.controls = firstColumn.controls.filter(control =>
    !Object.keys(control).some(key => key.startsWith("icon@"))
  );

  return result;
}
function makeLanguageFile(originalText, selectedSongs) {
  const lines = originalText.split(/\r?\n/);

  const preserved = lines.filter(line =>
    !/^[1234]name\.music\.\d+\s*=/.test(line)
  );

  const generated = [];

  selectedSongs.forEach((song, index) => {
    const number = index + 1;

    const safeTitle = String(song.title || `Música ${number}`)
      .replace(/[\r\n\t]/g, " ")
      .replace(/=/g, "-")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 100);

    generated.push(
      `1name.music.${number}= Título >`,
      `2name.music.${number}= ${safeTitle}`,
      `3name.music.${number}= Duração >`,
      `4name.music.${number}= ${formatDuration(song.duration)}`
    );
  });

  return [...preserved, "", ...generated, ""].join("\n");
}

async function showGenerationProgress(percent, message) {
  setGenerationProgress(percent, message);

  // Dá tempo para o navegador atualizar a tela.
  await new Promise(resolve => setTimeout(resolve, 80));
}

async function generatePack() {
  if (isGenerating || songs.length === 0) return;

  const selectedSongs = [...songs];

  isGenerating = true;
  render();

  generateButton.textContent = "Gerando...";
  await showGenerationProgress(1, "Preparando a textura-base...");

  try {
    if (!window.JSZip) {
      throw new Error("A biblioteca ZIP não foi carregada.");
    }

    await showGenerationProgress(2, "Conectando à textura-base...");

    const baseBlob = await new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();

      xhr.open("GET", new URL("assets/base.mcpack", document.baseURI).href, true);
      xhr.responseType = "blob";
      xhr.timeout = 20000;

      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(xhr.response);
        } else {
          reject(new Error(
            `Erro ao carregar textura-base: HTTP ${xhr.status}.`
          ));
        }
      };

      xhr.onerror = () => reject(
        new Error("Falha de conexão ao buscar a textura-base.")
      );

      xhr.ontimeout = () => reject(
        new Error("Tempo esgotado ao baixar a textura-base (20 segundos).")
      );

      xhr.send();
    });

    await showGenerationProgress(3, "Recebendo dados da textura-base...");

    await showGenerationProgress(4, `Textura recebida: ${Math.round(baseBlob.size / 1024)} KB`);
    await showGenerationProgress(4, "Abrindo estrutura ZIP da textura...");
    const zip = await JSZip.loadAsync(baseBlob);
    await showGenerationProgress(5, "Textura-base aberta! Preparando conversor...");


    await showGenerationProgress(6, "Carregando FFmpeg (aproximadamente 31 MB)...");
    const ffmpeg = await getFFmpeg();
    await showGenerationProgress(8, "Conversor carregado! Preparando músicas...");

    const audioFolder = "sounds/phone/music/";
    const conversionCountStatus = document.getElementById("conversionCount");
    let convertedSongs = 0;

    conversionCountStatus.hidden = false;
    conversionCountStatus.textContent =
      `Músicas convertidas: 0 de ${selectedSongs.length}`;

    // Remove todos os áudios antigos da textura-base.
    for (const filename of Object.keys(zip.files)) {
      if (
        filename.startsWith(audioFolder) &&
        /^music_\d+\.ogg$/i.test(filename.slice(audioFolder.length))
      ) {
        zip.remove(filename);
      }
    }

    // Converte cada música individualmente.
    for (let i = 0; i < selectedSongs.length; i++) {
      const song = selectedSongs[i];
      const number = i + 1;

      const inputName = `input_${number}.mp3`;
      const outputName = `music_${number}.ogg`;

      await showGenerationProgress(
        5 + (i / selectedSongs.length) * 70,
        `Convertendo música ${number} de ${selectedSongs.length}: ${song.title}`
      );

      try {
        const inputData = new Uint8Array(await song.file.arrayBuffer());

        await ffmpeg.writeFile(inputName, inputData);

        const exitCode = await ffmpeg.exec([
          "-i", inputName,
          "-vn",
          "-c:a", "libvorbis",
          "-q:a", "5",
          outputName
        ]);

        if (exitCode !== 0) {
          throw new Error(`FFmpeg retornou código ${exitCode}.`);
        }

        const outputData = await ffmpeg.readFile(outputName);

        if (!outputData || outputData.length === 0) {
          throw new Error("O arquivo OGG ficou vazio.");
        }

        zip.file(audioFolder + outputName, outputData);

        convertedSongs++;
        conversionCountStatus.textContent =
          `Músicas convertidas: ${convertedSongs} de ${selectedSongs.length}`;

      } finally {
        try {
          await ffmpeg.deleteFile(inputName);
        } catch (_) {}

        try {
          await ffmpeg.deleteFile(outputName);
        } catch (_) {}
      }
    }

    await showGenerationProgress(78, "Ajustando quantidade de músicas no player...");

    // Atualiza a lista de músicas do player.
    const mainPath = "ui/phone/app/play/main.json";
    const mainText = await zip.file(mainPath).async("string");
    const mainData = JSON.parse(mainText);

    mainData.home_screen_content.controls =
      makePlayerControls(selectedSongs.length);

    zip.file(mainPath, JSON.stringify(mainData, null, 2));

    // Atualiza os ícones do player.
    const soundsPath = "ui/phone/app/play/sounds.json";
    const soundsText = await zip.file(soundsPath).async("string");

    const soundsClean = soundsText.replace(/\/\/.*$/gm, "");
    const soundsData = JSON.parse(soundsClean);

    zip.file(
      soundsPath,
      JSON.stringify(
        makeSoundsUI(soundsData, selectedSongs.length),
        null,
        2
      )
    );

    // Atualiza as definições de áudio.
    const definitionsPath = "sounds/sound_definitions.json";
    const definitionsText = await zip.file(definitionsPath).async("string");
    const definitionsData = JSON.parse(definitionsText);

    zip.file(
      definitionsPath,
      JSON.stringify(
        makeSoundDefinitions(definitionsData, selectedSongs.length),
        null,
        2
      )
    );

    await showGenerationProgress(84, "Atualizando títulos e durações...");

    // Atualiza os dois arquivos de idioma.
    for (const language of ["pt_BR.lang", "en_US.lang"]) {
      const path = `texts/${language}`;
      const original = await zip.file(path).async("string");

      zip.file(
        path,
        makeLanguageFile(original, selectedSongs)
      );
    }

    await showGenerationProgress(90, "Montando arquivo .mcpack...");

    const outputBlob = await zip.generateAsync(
      {
        type: "blob",
        mimeType: "application/zip",
        compression: "DEFLATE",
        compressionOptions: { level: 6 }
      },
      metadata => {
        setGenerationProgress(
          90 + metadata.percent * 0.1,
          `Finalizando textura... ${Math.round(metadata.percent)}%`
        );
        }
    );

    const downloadUrl = URL.createObjectURL(outputBlob);
    const link = document.createElement("a");

    link.href = downloadUrl;
    link.download = "YouTube_Music_Personalizado.mcpack";

    document.body.appendChild(link);
    link.click();
    link.remove();

    await showGenerationProgress(
      100,
      `${selectedSongs.length} música(s) adicionada(s). Download iniciado!`
    );

  } catch (error) {
    console.error("Erro ao gerar textura:", error);

    await showGenerationProgress(0, "Não foi possível gerar a textura.");

    alert(
      "Erro ao gerar a textura:\n\n" +
      (error && error.message ? error.message : String(error)) +
      "\n\nConfira o console do navegador para mais detalhes."
    );

  } finally {
    isGenerating = false;
    generateButton.textContent = "Gerar textura (.mcpack)";
    render();
  }
}

render();
