document.addEventListener("DOMContentLoaded", () => {
    const videoContainer = document.getElementById("video-container");
    const zoomContainer = document.getElementById("zoom-container");
    const blackout = document.getElementById("blackout");
    const uiOverlay = document.querySelector(".ui-overlay");
    const soundToggle = document.getElementById("sound-toggle");
    const preloader = document.getElementById("preloader");
    const skipPreloaderBtn = document.getElementById("skip-preloader");
    const iconUnmuted = document.getElementById("icon-unmuted");
    const iconMuted = document.getElementById("icon-muted");
    const btnText = soundToggle.querySelector(".btn-text");
    const glitchText = document.querySelector(".glitch-text");
    const terminal = document.getElementById("system-terminal");

    // News Elements
    const newsPanel = document.getElementById("news-panel");
    const newsToggle = document.getElementById("news-toggle");
    const newsClose = document.getElementById("news-close");
    const newsTicker = document.getElementById("news-ticker");
    const hitboxNews = document.getElementById("hitbox-news");

    const hitboxes = document.querySelectorAll(".hitbox");
    const tooltips = {
        acam: document.getElementById("tooltip-acam"),
        collage: document.getElementById("tooltip-collage")
    };

    let activeVideo = null;
    let isMuted = true;
    let currentTooltip = null;
    let activeMobileApp = null;
    let preloaderDismissed = false;
    let terminalStarted = false;
    const preloadedVideos = {};

    // --- AUDIO ENGINE ---
    const AudioEngine = {
        ctx: null, hum: null, humGain: null,
        init() {
            if (this.ctx) return;
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) return;
            this.ctx = new AudioCtx();
            const bufferSize = 2 * this.ctx.sampleRate;
            const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
            const output = noiseBuffer.getChannelData(0);
            for (let i = 0; i < bufferSize; i++) output[i] = Math.random() * 2 - 1;
            this.hum = this.ctx.createBufferSource();
            this.hum.buffer = noiseBuffer;
            this.hum.loop = true;
            const filter = this.ctx.createBiquadFilter();
            filter.type = "lowpass"; filter.frequency.value = 150;
            this.humGain = this.ctx.createGain(); this.humGain.gain.value = 0;
            this.hum.connect(filter); filter.connect(this.humGain); this.humGain.connect(this.ctx.destination);
            this.hum.start();
        },
        setMute(muted) {
            if (!this.ctx) this.init();
            if (!this.ctx || !this.humGain) return;
            if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
            this.humGain.gain.setTargetAtTime(muted ? 0 : 0.05, this.ctx.currentTime, 0.5);
        },
        playBlip() {
            if (isMuted || !this.ctx) return;
            const osc = this.ctx.createOscillator(); const g = this.ctx.createGain();
            osc.type = "square"; osc.frequency.value = 800;
            g.gain.setValueAtTime(0.02, this.ctx.currentTime);
            g.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + 0.1);
            osc.connect(g); g.connect(this.ctx.destination);
            osc.start(); osc.stop(this.ctx.currentTime + 0.1);
        },
        playWhoosh() {
            if (isMuted || !this.ctx) return;
            const noise = this.ctx.createBufferSource();
            const bufferSize = this.ctx.sampleRate;
            const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
            const data = buffer.getChannelData(0);
            for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
            noise.buffer = buffer;
            const filter = this.ctx.createBiquadFilter();
            filter.type = "lowpass"; filter.frequency.setValueAtTime(100, this.ctx.currentTime);
            filter.frequency.exponentialRampToValueAtTime(3000, this.ctx.currentTime + 0.5);
            const g = this.ctx.createGain();
            g.gain.setValueAtTime(0, this.ctx.currentTime);
            g.gain.linearRampToValueAtTime(0.1, this.ctx.currentTime + 0.1);
            g.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + 1);
            noise.connect(filter); filter.connect(g); g.connect(this.ctx.destination);
            noise.start();
        }
    };

    // --- SCRAMBLE TEXT ENGINE ---
    const ScrambleEngine = {
        chars: "!<>-_\\/[]{}—=+*^?#________",
        scramble(el, duration = 1000) {
            const originalText = el.dataset.originalText || el.innerText;
            el.dataset.originalText = originalText;
            let frame = 0;
            const totalFrames = Math.max(1, Math.floor(duration / 16));

            const update = () => {
                let output = "";
                let complete = 0;
                for (let i = 0; i < originalText.length; i++) {
                    const char = originalText[i];
                    if (char === " " || i < (frame / totalFrames) * originalText.length) {
                        output += char;
                        complete++;
                    } else {
                        output += this.chars[Math.floor(Math.random() * this.chars.length)];
                    }
                }
                el.innerText = output;
                if (complete < originalText.length) {
                    frame++;
                    requestAnimationFrame(update);
                } else {
                    el.innerText = originalText;
                }
            };
            update();
        }
    };

    // --- TERMINAL LOGIC ---
    const TerminalLogic = {
        logs: ["INITIALIZING NEURAL NET...", "LOADING WEIGHTS: v4.02", "SCANNING INTERFACE...", "READY FOR UPLINK", "LATENT SPACE MAPPING...", "SYNCHRONIZING LABS...", "ENCODING CINEMATIC BUFFER", "STABILIZING ML PIPELINE", "UPDATING R&D NODES...", "UPLINK ACTIVE"],
        init() {
            if (terminalStarted) return;
            terminalStarted = true;
            setInterval(() => {
                const line = document.createElement("div");
                line.className = "terminal-line";
                line.textContent = `> ${this.logs[Math.floor(Math.random() * this.logs.length)]}`;
                terminal.appendChild(line);
                if (terminal.children.length > 5) terminal.removeChild(terminal.firstChild);
            }, 3000);
        }
    };

    function dismissPreloader() {
        if (preloaderDismissed) return;
        preloaderDismissed = true;
        if (preloader) preloader.classList.add("hidden");
        preloadTransitions();
        TerminalLogic.init();
    }

    // Fallback so slow connections or skipped loaders never trap the user behind #preloader
    setTimeout(dismissPreloader, 2500);
    if (skipPreloaderBtn) {
        skipPreloaderBtn.addEventListener("click", dismissPreloader);
    }

    function initVideo() {
        const isMobile = window.innerWidth <= 768;
        const videoSrc = isMobile ? "labloopvert.mp4" : "labloop.mp4";
        if (activeVideo && activeVideo.dataset.mobile !== String(isMobile)) videoContainer.innerHTML = "";
        if (!videoContainer.querySelector("video")) {
            const video = document.createElement("video");
            video.src = videoSrc; video.loop = true; video.muted = isMuted; video.playsInline = true;
            video.setAttribute("webkit-playsinline", "true"); video.dataset.mobile = isMobile;
            video.oncanplaythrough = () => {
                video.classList.add("loaded");
                setTimeout(dismissPreloader, 800);
            };
            video.onerror = dismissPreloader;
            videoContainer.appendChild(video);
            video.play().catch(dismissPreloader);
            activeVideo = video;
        }
    }

    function preloadTransitions() {
        const videosToPreload = ["camzoom.mp4", "camzoomvert.mp4", "projzoom.mp4", "projzoomvert.mp4"];
        videosToPreload.forEach(src => {
            if (!preloadedVideos[src]) {
                const v = document.createElement("video");
                v.src = src; v.preload = "auto"; v.muted = true; v.playsInline = true;
                v.setAttribute("webkit-playsinline", "true"); v.style.display = "none";
                document.body.appendChild(v); preloadedVideos[src] = v;
            }
        });
    }

    // --- NEWS LOGIC ---
    function openNews() {
        newsPanel.classList.add("active");
        newsPanel.setAttribute("aria-hidden", "false");
        newsToggle.setAttribute("aria-expanded", "true");
        AudioEngine.playBlip();

        // Trigger scramble on titles and paragraphs
        setTimeout(() => {
            newsPanel.querySelectorAll("h3, p, .news-meta").forEach((el, index) => {
                setTimeout(() => ScrambleEngine.scramble(el, 800), index * 100);
            });
        }, 300);
    }
    function closeNews() {
        newsPanel.classList.remove("active");
        newsPanel.setAttribute("aria-hidden", "true");
        newsToggle.setAttribute("aria-expanded", "false");
    }

    newsToggle.addEventListener("click", () => {
        if (newsPanel.classList.contains("active")) closeNews();
        else openNews();
    });
    newsClose.addEventListener("click", closeNews);
    newsTicker.addEventListener("click", openNews);
    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape") {
            if (newsPanel.classList.contains("active")) closeNews();
            if (currentTooltip) {
                currentTooltip.classList.remove("active");
                currentTooltip = null;
                activeMobileApp = null;
            }
        }
    });

    hitboxNews.addEventListener("mouseenter", () => {
        if (window.innerWidth > 768) {
            newsTicker.classList.add("active");
            ScrambleEngine.scramble(newsTicker.querySelector(".ticker-inner"), 500);
        }
    });
    hitboxNews.addEventListener("mouseleave", () => {
        if (window.innerWidth > 768) newsTicker.classList.remove("active");
    });
    hitboxNews.addEventListener("click", openNews);

    window.addEventListener("mousemove", (e) => {
        if (currentTooltip && window.innerWidth > 768) {
            currentTooltip.style.left = e.clientX + "px";
            currentTooltip.style.top = e.clientY + "px";
        }
    });

    // Make each project card itself a working transition link (desktop keyboard/click & mobile tap)
    Object.entries(tooltips).forEach(([app, card]) => {
        if (!card) return;
        card.addEventListener("click", (e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
            e.preventDefault();
            triggerTransition(app, card.href);
        });
    });

    hitboxes.forEach(hitbox => {
        if (hitbox.id === "hitbox-news") return;
        hitbox.addEventListener("mouseenter", (e) => {
            if (window.innerWidth > 768) {
                const app = hitbox.dataset.app;
                if (tooltips[app]) {
                    currentTooltip = tooltips[app];
                    currentTooltip.style.left = e.clientX + "px";
                    currentTooltip.style.top = e.clientY + "px";
                    currentTooltip.classList.add("active");
                    AudioEngine.playBlip();
                }
            }
        });
        hitbox.addEventListener("mouseleave", () => {
            if (window.innerWidth > 768 && currentTooltip) {
                currentTooltip.classList.remove("active");
                currentTooltip = null;
            }
        });
        hitbox.addEventListener("click", (e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
            const app = hitbox.dataset.app;
            const url = hitbox.href || hitbox.dataset.url;
            const isMobile = window.innerWidth <= 768;
            e.preventDefault();
            if (isMobile && activeMobileApp !== app) {
                if (currentTooltip) currentTooltip.classList.remove("active");
                currentTooltip = tooltips[app];
                currentTooltip.classList.add("active");
                currentTooltip.style.left = "50%"; currentTooltip.style.top = "50%";
                activeMobileApp = app; AudioEngine.playBlip(); return;
            }
            triggerTransition(app, url);
        });
    });

    function triggerTransition(app, url) {
        if (!url) return;
        let navigated = false;
        const go = () => {
            if (navigated) return;
            navigated = true;
            window.location.assign(url);
        };

        const isMobile = window.innerWidth <= 768;
        const zoomSrc = (app === "acam") ? (isMobile ? "camzoomvert.mp4" : "camzoom.mp4") : (isMobile ? "projzoomvert.mp4" : "projzoom.mp4");
        const zoomVideo = preloadedVideos[zoomSrc];

        uiOverlay.classList.add("hidden");
        if (currentTooltip) currentTooltip.classList.remove("active");
        AudioEngine.playWhoosh();

        if (!zoomVideo || zoomVideo.readyState < 2) {
            blackout.classList.add("active");
            setTimeout(go, 350);
            return;
        }

        zoomContainer.innerHTML = ""; zoomVideo.style.display = "block";
        zoomVideo.muted = isMuted; zoomVideo.playsInline = true;
        zoomContainer.appendChild(zoomVideo); zoomContainer.classList.add("active");
        zoomVideo.currentTime = 0;

        const finishTransition = () => {
            blackout.classList.add("active");
            setTimeout(go, 600);
        };
        zoomVideo.onended = finishTransition;
        zoomVideo.onerror = finishTransition;
        setTimeout(finishTransition, 4000);
        zoomVideo.play().catch(() => {
            zoomVideo.muted = true;
            zoomVideo.play().catch(finishTransition);
        });
    }

    function toggleSound() {
        isMuted = !isMuted;
        if (activeVideo) {
            activeVideo.muted = isMuted;
            if (!isMuted) activeVideo.play().catch(() => {});
        }
        try {
            AudioEngine.setMute(isMuted);
        } catch (e) {
            console.warn("AudioEngine toggle failed:", e);
        }
        soundToggle.setAttribute("aria-pressed", String(!isMuted));
        if (isMuted) {
            iconMuted.classList.remove("hidden"); iconUnmuted.classList.add("hidden");
            btnText.textContent = "AUDIO.OFF"; glitchText.classList.remove("flicker");
        } else {
            iconMuted.classList.add("hidden"); iconUnmuted.classList.remove("hidden");
            btnText.textContent = "AUDIO.ON"; glitchText.classList.add("flicker");
        }
    }

    window.addEventListener("pageshow", (e) => {
        if (e.persisted) {
            blackout.classList.remove("active"); uiOverlay.classList.remove("hidden");
            zoomContainer.classList.remove("active"); zoomContainer.innerHTML = "";
            if (activeVideo) activeVideo.play().catch(() => {});
        }
    });

    initVideo();
    window.addEventListener("resize", () => {
        const wasMobile = activeVideo ? activeVideo.dataset.mobile === "true" : false;
        const isMobileNow = window.innerWidth <= 768;
        if (wasMobile !== isMobileNow) initVideo();
    });
    soundToggle.addEventListener("click", toggleSound);
});
