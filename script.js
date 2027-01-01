// ==================== CẤU HÌNH ====================
// Giao Thừa Tết Đinh Mùi: 00:00:00 ngày 06/02/2027 = Mùng 1 Tết
// Mặc định đếm theo giờ máy người xem. Người ở nước ngoài có thể chọn "Giờ Việt Nam"
// (hoặc mở index.html?gio=vn) để đón Giao Thừa cùng lúc với ở nhà.
// Thử nhanh hiệu ứng: mở index.html?test=15  -> đếm ngược 15 giây
const params = new URLSearchParams(window.location.search);
const testSeconds = parseInt(params.get('test'), 10);
const testMode = !isNaN(testSeconds);
const testTarget = testMode ? Date.now() + testSeconds * 1000 : 0;

const VN_OFFSET_MS = 7 * 3600000;
// Máy đang ở múi giờ UTC+7 thì giờ máy = giờ Việt Nam, không cần nút chọn
const localIsVN = new Date().getTimezoneOffset() === -420 && new Date(2027, 1, 6).getTimezoneOffset() === -420;
let useVNTime = false;
if (!localIsVN) {
    const gio = params.get('gio');
    if (gio === 'vn' || gio === 'may') {
        useVNTime = gio === 'vn';
    } else {
        try { useVNTime = localStorage.getItem('tetTz') === 'vn'; } catch (e) { /* bộ nhớ bị chặn */ }
    }
}

// 00:00 của một ngày (tháng tính từ 0), theo giờ Việt Nam hoặc giờ máy
function midnight(y, m, d, vn = useVNTime) {
    return vn ? Date.UTC(y, m, d) - VN_OFFSET_MS : new Date(y, m, d).getTime();
}

let targetTime, yearStart, yearSpan, totalDays;
function computeTargets() {
    targetTime = testMode ? testTarget : midnight(2027, 1, 6); // Mùng 1 Tết Đinh Mùi
    yearStart = midnight(2026, 1, 17);                          // Mùng 1 Tết Bính Ngọ
    yearSpan = targetTime - yearStart;
    totalDays = Math.max(1, Math.round(yearSpan / 86400000));
}
computeTargets();

// Log lì xì: dán URL Web App của Google Apps Script (kết thúc bằng /exec) vào đây.
// Để trống thì chỉ ghi ra Console (F12). Cách tạo: xem apps-script/lixi-log.gs
const LIXI_LOG_URL = 'https://script.google.com/macros/s/AKfycbx0PVOBYP6lCTvCalvi4oZxFi7BNfZWPIwxIV1DO2hz41D9jWHJ7Qk2Ui0h9Zb6g94CPA/exec';

const TEXT_COUNTDOWN = "Xuân Đinh Mùi Sắp Về";
const TEXT_NEW_YEAR = "Chúc Mừng Năm Mới";

const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const isSmall = window.innerWidth < 600;

const rand = (a, b) => Math.random() * (b - a) + a;
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const TAU = Math.PI * 2;
// Giá trị mặc định khi thiếu (thay cho toán tử ?? mà Safari iOS < 13.4 không hiểu)
const def = (v, d) => (v === undefined || v === null ? d : v);

// ==================== ÂM THANH PHÁO (tự tổng hợp bằng Web Audio) ====================
const SFX = {
    ctx: null,
    on: false,
    lastBoom: 0,

    init() {
        if (this.ctx) return;
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        const ctx = this.ctx = new AC();
        const comp = ctx.createDynamicsCompressor(); // tránh rè khi nhiều pháo cùng nổ
        comp.connect(ctx.destination);
        this.master = ctx.createGain();
        this.master.gain.value = 0.55;
        this.master.connect(comp);

        const sr = ctx.sampleRate;
        this.noise = ctx.createBuffer(1, sr * 3, sr);
        const nd = this.noise.getChannelData(0);
        for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;

        // Tiếng lách tách: các xung ngắn rải ngẫu nhiên
        this.crackleBuf = ctx.createBuffer(1, Math.floor(sr * 1.6), sr);
        const cd = this.crackleBuf.getChannelData(0);
        for (let k = 0; k < 90; k++) {
            const pos = Math.floor(Math.random() * (cd.length - 400));
            const amp = rand(0.3, 1) * (1 - pos / cd.length);
            for (let j = 0; j < 300; j++) cd[pos + j] += (Math.random() * 2 - 1) * amp * Math.exp(-j / 35);
        }
    },

    // iOS đời cũ: phải phát 1 đoạn im lặng ngay trong lần chạm đầu tiên mới "mở khóa" được âm thanh
    unlock() {
        if (!this.ctx) return;
        try {
            if (this.ctx.resume && this.ctx.state !== 'running') this.ctx.resume();
            const s = this.ctx.createBufferSource();
            s.buffer = this.ctx.createBuffer(1, 1, 22050);
            s.connect(this.ctx.destination);
            s.start(0);
        } catch (e) { /* bỏ qua */ }
    },

    // Nối các nút âm thanh lần lượt. Không dùng a.connect(b).connect(c) vì Safari < 14.1 trả về undefined
    wire(...nodes) {
        for (let i = 0; i < nodes.length - 1; i++) nodes[i].connect(nodes[i + 1]);
    },

    ready() {
        return this.on && this.ctx && this.ctx.state === 'running';
    },

    out(pan = 0) {
        if (!this.ctx.createStereoPanner) return this.master;
        const p = this.ctx.createStereoPanner();
        p.pan.value = Math.max(-1, Math.min(1, pan));
        p.connect(this.master);
        return p;
    },

    noiseSrc() {
        const s = this.ctx.createBufferSource();
        s.buffer = this.noise;
        return s;
    },

    env(g, t, peak, attack, release) {
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(peak, t + attack);
        g.gain.exponentialRampToValueAtTime(0.0001, t + attack + release);
    },

    // Tiếng "vút" khi pháo bay lên
    whistle(pan) {
        if (!this.ready()) return;
        const t = this.ctx.currentTime;
        const s = this.noiseSrc();
        const bp = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();
        bp.type = 'bandpass';
        bp.Q.value = 8;
        bp.frequency.setValueAtTime(500, t);
        bp.frequency.exponentialRampToValueAtTime(2200, t + 0.9);
        this.env(g, t, 0.1, 0.15, 0.85);
        this.wire(s, bp, g, this.out(pan));
        s.start(t, rand(0, 1));
        s.stop(t + 1.05);
    },

    // Tiếng "đùng" khi pháo nổ (âm thanh tới trễ hơn ánh sáng một chút)
    boom(pan, big = false) {
        if (!this.ready()) return;
        const now = performance.now();
        if (!big && now - this.lastBoom < 70) return;
        this.lastBoom = now;

        const t = this.ctx.currentTime + rand(0.05, 0.25);
        const vol = big ? 1 : rand(0.4, 0.75);
        const o = this.out(pan);

        const s = this.noiseSrc();
        const lp = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(big ? 2400 : 1600, t);
        lp.frequency.exponentialRampToValueAtTime(90, t + 1.4);
        this.env(g, t, vol, 0.012, big ? 2.2 : 1.5);
        this.wire(s, lp, g, o);
        s.start(t, rand(0, 0.5));
        s.stop(t + 2.4);

        const osc = this.ctx.createOscillator();
        const og = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(110, t);
        osc.frequency.exponentialRampToValueAtTime(35, t + 0.5);
        this.env(og, t, vol * 0.9, 0.01, 0.6);
        this.wire(osc, og, o);
        osc.start(t);
        osc.stop(t + 0.65);
    },

    crackle(pan, delay = 0.6) {
        if (!this.ready()) return;
        const t = this.ctx.currentTime + delay;
        const s = this.ctx.createBufferSource();
        s.buffer = this.crackleBuf;
        s.playbackRate.value = rand(0.85, 1.2);
        const hp = this.ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 1200;
        const g = this.ctx.createGain();
        g.gain.value = rand(0.25, 0.4);
        this.wire(s, hp, g, this.out(pan));
        s.start(t);
    },

    // Tiếng pháo dây "đẹt"
    pop(pan) {
        if (!this.ready()) return;
        const t = this.ctx.currentTime;
        const s = this.noiseSrc();
        const bp = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();
        bp.type = 'bandpass';
        bp.frequency.value = rand(900, 2200);
        bp.Q.value = 0.8;
        this.env(g, t, rand(0.5, 0.9), 0.004, rand(0.06, 0.12));
        this.wire(s, bp, g, this.out(pan));
        s.start(t, rand(0, 2));
        s.stop(t + 0.15);
    },

    // Nhịp "thình thịch" 10 giây cuối
    tick() {
        if (!this.ready()) return;
        const t = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(160, t);
        osc.frequency.exponentialRampToValueAtTime(50, t + 0.18);
        this.env(g, t, 0.8, 0.005, 0.28);
        this.wire(osc, g, this.master);
        osc.start(t);
        osc.stop(t + 0.3);
    },

    // Tiếng bút lông lướt trên giấy
    brush() {
        if (!this.ready()) return;
        const t0 = this.ctx.currentTime;
        for (let i = 0; i < 4; i++) {
            const t = t0 + i * 0.45 + rand(0, 0.1);
            const s = this.noiseSrc();
            const bp = this.ctx.createBiquadFilter();
            const g = this.ctx.createGain();
            bp.type = 'bandpass';
            bp.Q.value = 0.9;
            bp.frequency.setValueAtTime(rand(900, 1400), t);
            bp.frequency.linearRampToValueAtTime(rand(500, 800), t + 0.4);
            this.env(g, t, 0.09, 0.06, 0.35);
            this.wire(s, bp, g, this.master);
            s.start(t, rand(0, 2));
            s.stop(t + 0.45);
        }
    },

    // Tiếng đóng dấu "cộp"
    stamp() {
        if (!this.ready()) return;
        const t = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(140, t);
        osc.frequency.exponentialRampToValueAtTime(55, t + 0.15);
        this.env(g, t, 0.7, 0.004, 0.2);
        this.wire(osc, g, this.master);
        osc.start(t);
        osc.stop(t + 0.25);
        const s = this.noiseSrc();
        const lp = this.ctx.createBiquadFilter();
        const g2 = this.ctx.createGain();
        lp.type = 'lowpass';
        lp.frequency.value = 900;
        this.env(g2, t, 0.35, 0.003, 0.08);
        this.wire(s, lp, g2, this.master);
        s.start(t, rand(0, 2));
        s.stop(t + 0.1);
    },

    // Tiếng chuông khi mở lì xì
    chime() {
        if (!this.ready()) return;
        const t0 = this.ctx.currentTime;
        [1046.5, 1318.5, 1568, 2093].forEach((f, i) => {
            const t = t0 + i * 0.07;
            const o = this.ctx.createOscillator();
            const g = this.ctx.createGain();
            o.type = 'triangle';
            o.frequency.value = f;
            this.env(g, t, 0.22, 0.01, 0.9);
            this.wire(o, g, this.master);
            o.start(t);
            o.stop(t + 1);
        });
    }
};

// ==================== CANVAS LAYERS ====================
// bg: pháo hoa sau thẻ | fx: pháo chữ + tia lấp lánh trên cùng | confettiLayer: hoa mai/đào, xu vàng, giấy màu
// Mức hiệu ứng: 2 = đầy đủ, 1 = giảm, 0 = tiết kiệm (máy yếu / điện thoại đời cũ).
// Máy báo ít RAM/ít nhân hoặc bật "Tiết kiệm dữ liệu" thì bắt đầu từ mức 1; sau đó tự đo FPS để giảm tiếp.
const QUALITY = { level: 2, particles: 1 };
(function guessQuality() {
    const nav = window.navigator || {};
    const weak = (nav.deviceMemory && nav.deviceMemory <= 2) ||
        (nav.hardwareConcurrency && nav.hardwareConcurrency <= 2) ||
        (nav.connection && nav.connection.saveData);
    if (weak) QUALITY.level = 1;
})();
const DPR_MAX = Math.min(window.devicePixelRatio || 1, 2);
const dprFor = (level) => (level === 2 ? DPR_MAX : level === 1 ? Math.min(DPR_MAX, 1.5) : 1);
let DPR = dprFor(QUALITY.level);
let W = window.innerWidth;
let H = window.innerHeight;
const panOf = (x) => (x / W) * 1.6 - 0.8;

class Layer {
    constructor(canvas, mode) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.mode = mode; // 'fade' (để lại vệt sáng) | 'clear'
        this.items = [];
        this.resize();
    }

    resize() {
        this.canvas.width = W * DPR;
        this.canvas.height = H * DPR;
        this.ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    }

    add(item) {
        this.items.push(item);
    }

    // Chỉ cập nhật chuyển động, không vẽ: dùng khi máy chậm cần "đuổi kịp" thời gian thật
    step() {
        const items = this.items;
        let w = 0;
        for (let i = 0; i < items.length; i++) {
            const it = items[i];
            it.update(this);
            if (!it.dead) items[w++] = it;
        }
        items.length = w;
    }

    frame() {
        const c = this.ctx;
        if (this.mode === 'fade') {
            // Làm mờ dần về trong suốt -> giữ nền gradient + sao phía sau
            c.globalCompositeOperation = 'destination-out';
            c.fillStyle = 'rgba(0, 0, 0, 0.22)';
            c.fillRect(0, 0, W, H);
            c.globalCompositeOperation = 'lighter'; // cộng sáng -> pháo rực hơn
        } else {
            c.clearRect(0, 0, W, H);
            c.globalCompositeOperation = 'source-over';
        }
        c.lineCap = 'round';

        const items = this.items;
        const n = items.length;
        let w = 0;
        for (let i = 0; i < n; i++) {
            const it = items[i];
            it.update(this);
            if (!it.dead) {
                it.draw(c);
                items[w++] = it;
            }
        }
        for (let i = n; i < items.length; i++) items[w++] = items[i]; // item sinh ra trong frame
        items.length = w;

        c.globalAlpha = 1;
        c.globalCompositeOperation = 'source-over';
    }
}

const bg = new Layer(document.getElementById('fireworksCanvas'), 'fade');
const fx = new Layer(document.getElementById('fxCanvas'), 'fade');
const confettiLayer = new Layer(document.getElementById('confettiCanvas'), 'clear');

function resizeLayers() {
    W = window.innerWidth;
    H = window.innerHeight;
    bg.resize();
    fx.resize();
    confettiLayer.resize();
}
// Trên điện thoại, thanh địa chỉ ẩn/hiện khi cuộn cũng gây 'resize' -> gom lại, chỉ vẽ lại canvas khi đã dừng
let resizeTimer = null;
window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
        if (window.innerWidth !== W || window.innerHeight !== H) resizeLayers();
    }, 150);
});

// ==================== SPRITES (vẽ sẵn 1 lần cho nhẹ máy) ====================
function makeSprite(size, drawFn) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    g.translate(size / 2, size / 2);
    drawFn(g, size / 2);
    return c;
}

function flowerSprite(petal, light, center) {
    return makeSprite(64, (g, R) => {
        const r = R * 0.92;
        for (let k = 0; k < 5; k++) {
            g.save();
            g.rotate((k * TAU) / 5);
            const grad = g.createRadialGradient(0, -r * 0.15, r * 0.05, 0, -r * 0.5, r * 0.6);
            grad.addColorStop(0, light);
            grad.addColorStop(1, petal);
            g.fillStyle = grad;
            g.beginPath();
            g.ellipse(0, -r * 0.5, r * 0.34, r * 0.5, 0, 0, TAU);
            g.fill();
            g.restore();
        }
        g.fillStyle = center;
        g.beginPath();
        g.arc(0, 0, r * 0.16, 0, TAU);
        g.fill();
        g.fillStyle = '#fff3b0';
        for (let k = 0; k < 8; k++) {
            const a = (k * TAU) / 8;
            g.beginPath();
            g.arc(Math.cos(a) * r * 0.28, Math.sin(a) * r * 0.28, r * 0.05, 0, TAU);
            g.fill();
        }
    });
}

function petalSprite(petal, light) {
    return makeSprite(32, (g, R) => {
        const grad = g.createRadialGradient(0, R * 0.4, R * 0.1, 0, 0, R);
        grad.addColorStop(0, light);
        grad.addColorStop(1, petal);
        g.fillStyle = grad;
        g.beginPath();
        g.moveTo(0, R * 0.9);
        g.bezierCurveTo(R * 0.9, R * 0.3, R * 0.6, -R * 0.8, 0, -R * 0.55);
        g.bezierCurveTo(-R * 0.6, -R * 0.8, -R * 0.9, R * 0.3, 0, R * 0.9);
        g.fill();
    });
}

function coinSprite() {
    return makeSprite(48, (g, R) => {
        const r = R * 0.92;
        const grad = g.createRadialGradient(-r * 0.35, -r * 0.35, r * 0.1, 0, 0, r);
        grad.addColorStop(0, '#fff8d0');
        grad.addColorStop(0.45, '#ffd700');
        grad.addColorStop(1, '#b8860b');
        g.fillStyle = grad;
        g.beginPath();
        g.arc(0, 0, r, 0, TAU);
        g.fill();
        g.strokeStyle = '#8b6508';
        g.lineWidth = 1.5;
        g.stroke();
        g.beginPath();
        g.arc(0, 0, r * 0.75, 0, TAU);
        g.strokeStyle = 'rgba(139, 101, 8, 0.6)';
        g.lineWidth = 1;
        g.stroke();
        // Lỗ vuông giữa đồng xu
        const h = r * 0.26;
        g.globalCompositeOperation = 'destination-out';
        g.fillRect(-h, -h, h * 2, h * 2);
        g.globalCompositeOperation = 'source-over';
        g.strokeStyle = '#8b6508';
        g.lineWidth = 1.5;
        g.strokeRect(-h, -h, h * 2, h * 2);
    });
}

const SPR = {
    daoFlower: flowerSprite('#ff8fb1', '#ffe4ee', '#d81b60'),
    maiFlower: flowerSprite('#ffd54f', '#fffbe6', '#ff8f00'),
    daoPetal: petalSprite('#ff8fb1', '#ffe4ee'),
    maiPetal: petalSprite('#ffd54f', '#fffbe6'),
    coin: coinSprite()
};

// ==================== PARTICLES ====================
class Spark {
    constructor(x, y, vx, vy, o = {}) {
        this.x = this.px = x;
        this.y = this.py = y;
        this.vx = vx;
        this.vy = vy;
        this.color = o.color || '#fff';
        this.life = 1;
        this.decay = def(o.decay, rand(0.008, 0.02));
        this.friction = def(o.friction, 0.965);
        this.gravity = def(o.gravity, 0.05);
        this.size = def(o.size, 2);
        this.twinkle = o.twinkle || false;
        this.trail = o.trail || null;        // màu vệt tia (pháo cây dừa)
        this.onSplit = o.onSplit || null;    // pháo tách nhánh
        this.splitAt = def(o.splitAt, 0.55);
    }

    update(layer) {
        this.px = this.x;
        this.py = this.y;
        this.vx *= this.friction;
        this.vy = this.vy * this.friction + this.gravity;
        this.x += this.vx;
        this.y += this.vy;
        this.life -= this.decay;

        if (this.trail && Math.random() < 0.6) {
            layer.add(new Spark(this.x, this.y, rand(-0.3, 0.3), rand(0, 0.5),
                { color: this.trail, decay: rand(0.03, 0.06), gravity: 0.03, size: 1.2 }));
        }
        if (this.onSplit && this.life < this.splitAt) {
            this.onSplit(this, layer);
            this.dead = true;
            return;
        }
        if (this.life <= 0) this.dead = true;
    }

    draw(c) {
        let a = this.life;
        if (this.twinkle && Math.random() < 0.45) a *= 0.15;
        c.globalAlpha = a;
        c.strokeStyle = this.color;
        c.lineWidth = this.size;
        c.beginPath();
        c.moveTo(this.px, this.py);
        c.lineTo(this.x, this.y);
        c.stroke();
    }
}

// Quầng sáng lúc pháo nổ
class Flash {
    constructor(x, y, hue, r = 90) {
        this.x = x;
        this.y = y;
        this.hue = hue;
        this.r = r;
        this.life = 1;
    }

    update() {
        this.life -= 0.12;
        if (this.life <= 0) this.dead = true;
    }

    draw(c) {
        const g = c.createRadialGradient(this.x, this.y, 0, this.x, this.y, this.r);
        g.addColorStop(0, `hsla(${this.hue}, 100%, 85%, ${0.55 * this.life})`);
        g.addColorStop(1, `hsla(${this.hue}, 100%, 60%, 0)`);
        c.globalAlpha = 1;
        c.fillStyle = g;
        c.beginPath();
        c.arc(this.x, this.y, this.r, 0, TAU);
        c.fill();
    }
}

// Pháo bay lên đúng độ cao rồi nổ
class Rocket {
    constructor(x, targetY, onExplode) {
        this.x = this.px = x;
        this.y = this.py = H + 10;
        this.g = 0.16;
        const dist = Math.max(120, H - targetY);
        this.vy = -Math.sqrt(2 * this.g * dist);
        this.vx = rand(-0.6, 0.6);
        this.onExplode = onExplode;
        if (Math.random() < 0.6) SFX.whistle(panOf(x));
    }

    update(layer) {
        this.px = this.x;
        this.py = this.y;
        this.vy += this.g;
        this.x += this.vx;
        this.y += this.vy;
        layer.add(new Spark(this.x, this.y, rand(-0.6, 0.6), rand(0.5, 1.5),
            { color: `hsl(${rand(30, 50)}, 100%, 65%)`, decay: rand(0.04, 0.07), gravity: 0.02, size: 1.3 }));
        if (this.vy >= -0.4) {
            this.dead = true;
            this.onExplode(layer, this.x, this.y);
        }
    }

    draw(c) {
        c.globalAlpha = 1;
        c.strokeStyle = '#fff6d5';
        c.lineWidth = 2.5;
        c.beginPath();
        c.moveTo(this.px, this.py);
        c.lineTo(this.x, this.y);
        c.stroke();
    }
}

class Confetti {
    constructor(x, y, vx, vy, color) {
        this.x = x;
        this.y = y;
        this.vx = vx;
        this.vy = vy;
        this.rot = rand(0, TAU);
        this.vr = rand(-0.25, 0.25);
        this.w = rand(6, 11);
        this.h = rand(4, 7);
        this.wobble = rand(0, TAU);
        this.color = color || pick(CONFETTI_COLORS);
    }

    update() {
        this.vx *= 0.985;
        this.vy = Math.min(this.vy * 0.985 + 0.22, 3.2);
        this.wobble += 0.12;
        this.x += this.vx + Math.sin(this.wobble) * 0.8;
        this.y += this.vy;
        this.rot += this.vr;
        if (this.y > H + 30) this.dead = true;
    }

    draw(c) {
        c.save();
        c.translate(this.x, this.y);
        c.rotate(this.rot);
        c.scale(1, Math.cos(this.wobble)); // lật 3D
        c.globalAlpha = 1;
        c.fillStyle = this.color;
        c.fillRect(-this.w / 2, -this.h / 2, this.w, this.h);
        c.restore();
    }
}

// Đồng xu vàng xoay lật
class Coin {
    constructor(x, y, vx, vy) {
        this.x = x;
        this.y = y;
        this.vx = vx;
        this.vy = vy;
        this.s = rand(16, 26);
        this.flip = rand(0, TAU);
        this.vf = rand(0.12, 0.3);
        this.rot = rand(-0.5, 0.5);
    }

    update() {
        this.vx *= 0.99;
        this.vy = Math.min(this.vy + 0.3, 9);
        this.x += this.vx;
        this.y += this.vy;
        this.flip += this.vf;
        if (this.y > H + 40) this.dead = true;
    }

    draw(c) {
        c.save();
        c.translate(this.x, this.y);
        c.rotate(this.rot);
        c.scale(Math.max(0.08, Math.abs(Math.cos(this.flip))), 1);
        c.globalAlpha = 1;
        c.drawImage(SPR.coin, -this.s / 2, -this.s / 2, this.s, this.s);
        c.restore();
    }
}

// Khói pháo dây
class Smoke {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.r = rand(6, 10);
        this.life = 1;
        this.vx = rand(-0.3, 0.3);
        this.vy = rand(-0.8, -0.3);
    }

    update() {
        this.x += this.vx;
        this.y += this.vy;
        this.r += 0.6;
        this.life -= 0.012;
        if (this.life <= 0) this.dead = true;
    }

    draw(c) {
        const g = c.createRadialGradient(this.x, this.y, 0, this.x, this.y, this.r);
        g.addColorStop(0, `rgba(225, 225, 235, ${0.22 * this.life})`);
        g.addColorStop(1, 'rgba(225, 225, 235, 0)');
        c.globalAlpha = 1;
        c.fillStyle = g;
        c.beginPath();
        c.arc(this.x, this.y, this.r, 0, TAU);
        c.fill();
    }
}

// Hoa mai / hoa đào rơi, lật nghiêng như thật (không bao giờ hết, rơi xong quay lại từ trên)
class Blossom {
    constructor() {
        this.reset(true);
    }

    reset(initial) {
        const mai = Math.random() < 0.5;
        const flower = Math.random() < 0.4;
        this.img = flower ? (mai ? SPR.maiFlower : SPR.daoFlower) : (mai ? SPR.maiPetal : SPR.daoPetal);
        this.s = flower ? rand(14, 26) : rand(8, 14);
        this.x = rand(0, W);
        this.y = initial ? rand(-H, H) : rand(-80, -20);
        this.vy = rand(0.5, 1.2) * (this.s / 16);
        this.vx = rand(-0.4, 0.6);
        this.t = rand(0, TAU);
        this.sway = rand(0.6, 1.4);
        this.rot = rand(0, TAU);
        this.vr = rand(-0.03, 0.03);
        this.flip = rand(0, TAU);
        this.vf = rand(0.02, 0.06);
        this.alpha = rand(0.75, 1);
    }

    update() {
        this.t += 0.02;
        this.x += this.vx + Math.sin(this.t * this.sway) * 0.7;
        this.y += this.vy;
        this.rot += this.vr;
        this.flip += this.vf;
        if (this.y > H + 30 || this.x < -50 || this.x > W + 50) this.reset(false);
    }

    draw(c) {
        c.save();
        c.translate(this.x, this.y);
        c.rotate(this.rot);
        c.scale(Math.max(0.15, Math.abs(Math.cos(this.flip))), 1);
        c.globalAlpha = this.alpha;
        c.drawImage(this.img, -this.s / 2, -this.s / 2, this.s, this.s);
        c.restore();
    }
}

// ==================== CÁC KIỂU PHÁO HOA ====================
const SHAPES = ['peony', 'peony', 'ring', 'willow', 'palm', 'crossette', 'strobe', 'double', 'heart'];
const CRACKLY = ['willow', 'strobe', 'crossette', 'double'];
const CONFETTI_COLORS = ['#FFD700', '#FF4D4D', '#FF80AB', '#4FC3F7', '#69F0AE', '#FFFFFF', '#FF9F00', '#B388FF'];
const col = (h, l = 60) => `hsl(${h}, 100%, ${l}%)`;

// Điểm ngẫu nhiên trên mặt cầu (chiếu 2D) -> bông pháo tròn đầy như thật
function sphere(speed) {
    const z = rand(-1, 1);
    const t = rand(0, TAU);
    const r = Math.sqrt(1 - z * z) * speed;
    return [Math.cos(t) * r, Math.sin(t) * r];
}

function burst(layer, x, y, shape = pick(SHAPES), hue = rand(0, 360)) {
    const q = QUALITY.particles;
    const add = (vx, vy, o) => {
        if (q < 1 && Math.random() > q) return; // máy yếu: bỏ bớt hạt
        layer.add(new Spark(x, y, vx, vy, o));
    };
    layer.add(new Flash(x, y, hue, shape === 'willow' ? 130 : 95));
    const sp = rand(4.5, 6.5);

    SFX.boom(panOf(x));
    if (CRACKLY.includes(shape)) SFX.crackle(panOf(x), rand(0.5, 0.9));

    switch (shape) {
        case 'peony':
            for (let i = 0; i < 150; i++) {
                const [vx, vy] = sphere(sp);
                add(vx, vy, { color: col(hue + rand(-15, 15)) });
            }
            break;

        case 'double': {
            const hue2 = (hue + 150) % 360;
            for (let i = 0; i < 120; i++) {
                const [vx, vy] = sphere(sp);
                add(vx, vy, { color: col(hue) });
            }
            for (let i = 0; i < 60; i++) {
                const [vx, vy] = sphere(sp * 0.45);
                add(vx, vy, { color: col(hue2, 70), twinkle: true });
            }
            break;
        }

        case 'ring': {
            const n = 70;
            const tilt = rand(0.3, 1);
            const rot = rand(0, TAU);
            for (let i = 0; i < n; i++) {
                const a = (i / n) * TAU;
                const rx = Math.cos(a) * sp;
                const ry = Math.sin(a) * sp * tilt;
                add(rx * Math.cos(rot) - ry * Math.sin(rot), rx * Math.sin(rot) + ry * Math.cos(rot),
                    { color: col(hue, 65), gravity: 0.03, size: 2.4 });
            }
            for (let i = 0; i < 25; i++) {
                const [vx, vy] = sphere(1.5);
                add(vx, vy, { color: '#fff', twinkle: true, decay: 0.025 });
            }
            break;
        }

        case 'heart':
            for (let i = 0; i < 100; i++) {
                const t = (i / 100) * TAU;
                const hx = 16 * Math.pow(Math.sin(t), 3);
                const hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
                add(hx * sp / 17, hy * sp / 17,
                    { color: col(rand(335, 355), 65), gravity: 0.015, friction: 0.955, decay: rand(0.01, 0.015), size: 2.4 });
            }
            break;

        case 'willow': // liễu vàng rủ xuống, lấp lánh
            for (let i = 0; i < 120; i++) {
                const [vx, vy] = sphere(sp * 0.7);
                add(vx, vy, { color: col(rand(38, 48), rand(55, 70)), decay: rand(0.005, 0.009), gravity: 0.035, friction: 0.975, size: 1.6, twinkle: true });
            }
            break;

        case 'palm': // cây dừa: ít nhánh, to, có vệt tia
            for (let i = 0; i < 16; i++) {
                const a = (i / 16) * TAU + rand(-0.1, 0.1);
                add(Math.cos(a) * sp * 1.1, Math.sin(a) * sp * 1.1,
                    { color: col(hue, 70), size: 3, decay: 0.012, gravity: 0.06, trail: col(rand(35, 50), 60) });
            }
            break;

        case 'crossette': // mỗi tia tách thành 4 tia nhỏ
            for (let i = 0; i < 26; i++) {
                const [vx, vy] = sphere(sp);
                add(vx, vy, {
                    color: col(hue, 70), size: 2.4, decay: 0.016,
                    onSplit: (p, l) => {
                        const base = rand(0, TAU);
                        for (let k = 0; k < 4; k++) {
                            const a = base + k * Math.PI / 2;
                            l.add(new Spark(p.x, p.y, Math.cos(a) * 2.2, Math.sin(a) * 2.2,
                                { color: col((hue + 40) % 360, 70), decay: rand(0.02, 0.03) }));
                        }
                    }
                });
            }
            break;

        case 'strobe': // bạc nhấp nháy
            for (let i = 0; i < 130; i++) {
                const [vx, vy] = sphere(sp);
                add(vx, vy, { color: Math.random() < 0.5 ? '#ffffff' : col(hue, 80), twinkle: true, decay: rand(0.008, 0.013), size: 1.8 });
            }
            break;
    }
}

function launchFirework(x, y, shape) {
    if (bg.items.length > 3500 * QUALITY.particles) return; // giới hạn để máy yếu không giật
    const fx0 = def(x, rand(W * 0.08, W * 0.92));
    const fy0 = def(y, rand(H * 0.1, H * 0.5));
    bg.add(new Rocket(fx0, fy0, (l, ex, ey) => burst(l, ex, ey, shape)));
}

// ==================== PHÁO HOA CHỮ ====================
class TextSpark {
    constructor(sx, sy, tx, ty, color) {
        this.x = this.px = this.sx = sx;
        this.y = this.py = this.sy = sy;
        this.tx = tx;
        this.ty = ty;
        this.color = color;
        this.t = -Math.floor(rand(0, 8));
        this.life = 1;
        this.hold = rand(110, 150);
    }

    update() {
        this.px = this.x;
        this.py = this.y;
        this.t++;
        const T = 50;
        if (this.t <= 0) return;
        if (this.t < T) {
            const k = 1 - Math.pow(1 - this.t / T, 3); // easeOutCubic
            this.x = this.sx + (this.tx - this.sx) * k;
            this.y = this.sy + (this.ty - this.sy) * k;
        } else if (this.t < T + this.hold) {
            this.x = this.tx + rand(-0.4, 0.4);
            this.y = this.ty + rand(-0.4, 0.4);
        } else {
            if (this.vy === undefined) {
                this.vx = rand(-0.4, 0.4);
                this.vy = rand(0, 0.6);
            }
            this.vy += 0.035;
            this.x += this.vx;
            this.y += this.vy;
            this.life -= 0.014;
            if (this.life <= 0) this.dead = true;
        }
    }

    draw(c) {
        let a = this.life;
        if (Math.random() < 0.15) a *= 0.3;
        c.globalAlpha = a;
        c.strokeStyle = this.color;
        c.lineWidth = 2.2;
        c.beginPath();
        c.moveTo(this.px, this.py);
        c.lineTo(this.x + 0.01, this.y);
        c.stroke();
    }
}

function textFirework(text, cy = H * 0.3) {
    const fontSize = Math.min(W / (text.length * 0.62), 240);
    const font = `600 ${fontSize}px Montserrat, sans-serif`;
    const off = document.createElement('canvas');
    const o = off.getContext('2d');
    o.font = font;
    const tw = Math.ceil(o.measureText(text).width);
    off.width = tw + 20;
    off.height = Math.ceil(fontSize * 1.6); // chừa chỗ cho dấu tiếng Việt
    o.font = font;
    o.textBaseline = 'middle';
    o.fillStyle = '#fff';
    o.fillText(text, 10, off.height / 2);

    const data = o.getImageData(0, 0, off.width, off.height).data;
    const step = Math.max(4, Math.round(fontSize / 34)) + (2 - QUALITY.level); // máy yếu: ít điểm hơn
    const cx = W / 2;
    const left = cx - off.width / 2;
    const top = cy - off.height / 2;

    SFX.boom(0, true);
    SFX.crackle(0, 0.8);
    fx.add(new Flash(cx, cy, 45, 220));
    for (let y = 0; y < off.height; y += step) {
        for (let x = 0; x < off.width; x += step) {
            if (data[(y * off.width + x) * 4 + 3] > 128) {
                const hue = 30 + (x / off.width) * 25; // vàng -> cam
                fx.add(new TextSpark(cx, cy, left + x, top + y, col(hue, rand(55, 75))));
            }
        }
    }
    for (let i = 0; i < 80; i++) {
        const [vx, vy] = sphere(9);
        fx.add(new Spark(cx, cy, vx, vy, { color: col(rand(35, 55), 70), decay: 0.02, twinkle: true }));
    }
}

function launchTextFirework(text, cy = H * 0.3) {
    fx.add(new Rocket(W / 2, cy, () => textFirework(text, cy)));
}

// ==================== PHÁO GIẤY & XU VÀNG ====================
function confettiCannons() {
    const q = QUALITY.particles;
    for (let i = 0; i < 160 * q; i++) {
        confettiLayer.add(new Confetti(0, H, rand(4, 16), rand(-22, -10)));
        confettiLayer.add(new Confetti(W, H, -rand(4, 16), rand(-22, -10)));
    }
    for (let i = 0; i < 120 * q; i++) {
        confettiLayer.add(new Confetti(rand(0, W), rand(-200, -10), rand(-1, 1), rand(0, 2)));
    }
}

function coinBurst(x, y, n) {
    n = Math.ceil(n * QUALITY.particles);
    for (let i = 0; i < n; i++) confettiLayer.add(new Coin(x, y, rand(-7, 7), rand(-15, -6)));
}

function coinRain(n) {
    n = Math.ceil(n * QUALITY.particles);
    for (let i = 0; i < n; i++) confettiLayer.add(new Coin(rand(0, W), rand(-H * 0.6, -20), rand(-0.5, 0.5), rand(0, 2)));
}

function sparkleAt(x, y, n = 24) {
    fx.add(new Flash(x, y, 45, 60));
    for (let i = 0; i < n; i++) {
        const [vx, vy] = sphere(4);
        fx.add(new Spark(x, y, vx, vy, { color: pick(['#fff6c4', '#ffd700', '#ff8a80']), decay: rand(0.03, 0.05), twinkle: true }));
    }
}

// ==================== VÒNG LẶP CHÍNH ====================
let fireworkRate = 0.015; // Trước Giao Thừa: pháo thưa
let finaleUntil = 0;      // Thời điểm kết thúc màn pháo hoa lớn

// Chuyển động luôn tính theo 60 bước/giây: màn 90/120/144Hz không bị nhanh gấp đôi,
// máy chậm (30fps) thì tính 2 bước rồi mới vẽ 1 lần -> pháo vẫn bay đúng tốc độ.
const STEP_MS = 1000 / 60;
let lastFrame = 0;
let stepAcc = 0;

function logicStep() {
    const inFinale = Date.now() < finaleUntil;
    const rate = inFinale ? 0.09 * (0.5 + QUALITY.particles / 2) : fireworkRate;
    if (Math.random() < rate) launchFirework();
}

function animate(now) {
    requestAnimationFrame(animate);
    now = now || performance.now();
    let dt = lastFrame ? now - lastFrame : STEP_MS;
    lastFrame = now;
    if (dt > 250) dt = STEP_MS; // vừa quay lại từ tab ẩn: không tua nhanh
    stepAcc += dt;
    if (stepAcc < STEP_MS - 1) return; // màn tần số cao: bỏ qua khung này
    const steps = Math.min(3, Math.max(1, Math.floor((stepAcc + 1) / STEP_MS)));
    stepAcc -= steps * STEP_MS;
    if (stepAcc > STEP_MS * 3 || stepAcc < -STEP_MS / 2) stepAcc = 0;

    for (let i = 1; i < steps; i++) {
        logicStep();
        bg.step();
        fx.step();
        confettiLayer.step();
    }
    logicStep();
    bg.frame();
    fx.frame();
    confettiLayer.frame();
    watchFps(now, dt);
}

// Đo FPS mỗi 2 giây; chậm liên tục thì giảm mức hiệu ứng (chỉ giảm, không tăng lại để khỏi chập chờn)
const fpsMon = { start: 0, frames: 0, slow: 0, since: performance.now() + 3000 };
function watchFps(now, dt) {
    if (document.hidden || now < fpsMon.since || QUALITY.level === 0) return;
    if (!fpsMon.start) fpsMon.start = now;
    fpsMon.frames++;
    const span = now - fpsMon.start;
    if (span < 2000) return;
    const fps = (fpsMon.frames * 1000) / span;
    fpsMon.start = now;
    fpsMon.frames = 0;
    fpsMon.slow = fps < 42 ? fpsMon.slow + 1 : 0;
    if (fpsMon.slow >= 2) {
        fpsMon.slow = 0;
        setQuality(QUALITY.level - 1);
    }
}

function setQuality(level) {
    level = Math.max(0, Math.min(2, level));
    QUALITY.level = level;
    QUALITY.particles = [0.4, 0.65, 1][level];
    document.documentElement.classList.toggle('fx-lite', level < 2);
    document.documentElement.classList.toggle('fx-min', level === 0);
    const d = dprFor(level);
    if (d !== DPR) {
        DPR = d;
        resizeLayers();
    }
    console.info(`[Hiệu ứng] mức ${level} (0 = tiết kiệm, 2 = đầy đủ)`);
}

// ==================== BẦU TRỜI: SAO, CỰC QUANG, ĐÈN TRỜI, SAO BĂNG ====================
let starfieldEl = null;
let skyLanternBox = null;

function createStarfield() {
    const aurora = document.createElement('div');
    aurora.id = 'aurora';
    starfieldEl = document.createElement('div');
    starfieldEl.id = 'starfield';
    const tints = ['#ffffff', '#ffffff', '#ffffff', '#ffe9a8', '#cfe6ff'];
    const n = Math.round((isSmall ? 70 : 140) * QUALITY.particles);
    let html = '';
    for (let i = 0; i < n; i++) {
        const big = Math.random() < 0.07;
        const s = big ? rand(2.2, 3.2) : rand(0.7, 1.8);
        html += `<i class="${big ? 'big' : ''}" style="left:${rand(0, 100).toFixed(2)}%;top:${rand(0, 100).toFixed(2)}%;` +
            `width:${s.toFixed(1)}px;height:${s.toFixed(1)}px;background:${pick(tints)};` +
            `animation-duration:${rand(1.6, 4.5).toFixed(2)}s;animation-delay:${(-rand(0, 4)).toFixed(2)}s"></i>`;
    }
    starfieldEl.innerHTML = html;
    document.body.prepend(starfieldEl);
    document.body.prepend(aurora);
}

function createSkyLanterns() {
    skyLanternBox = document.createElement('div');
    skyLanternBox.id = 'sky-lanterns';
    document.body.appendChild(skyLanternBox);
    const count = isSmall ? 7 : 12;
    for (let i = 0; i < count; i++) {
        const l = document.createElement('div');
        l.className = 'sky-lantern';
        const s = rand(0.5, 1.3);
        const dur = rand(22, 38) / s;
        l.style.setProperty('--s', s.toFixed(2));
        l.style.left = `${rand(2, 96)}vw`;
        l.style.animationDuration = `${dur}s`;
        l.style.animationDelay = `${-rand(0, dur)}s`;
        l.innerHTML = '<div class="sky-lantern-body"></div>';
        l.firstChild.style.animationDelay = `${-rand(0, 4)}s`;
        skyLanternBox.appendChild(l);
    }
}

function shootingStar() {
    const s = document.createElement('div');
    s.className = 'shooting-star';
    const goRight = Math.random() < 0.5;
    s.style.top = `${rand(2, 35)}vh`;
    s.style.left = goRight ? `${rand(0, 50)}vw` : `${rand(50, 100)}vw`;
    s.style.setProperty('--a', `${goRight ? rand(15, 35) : rand(145, 165)}deg`);
    s.addEventListener('animationend', () => s.remove());
    document.body.appendChild(s);
    setTimeout(shootingStar, rand(2500, 6000));
}

// ==================== CHUỘT: TIA LẤP LÁNH + THẺ NGHIÊNG 3D + CHIỀU SÂU ====================
const cardEl = document.querySelector('.card');
let pointerPos = null;
let tiltQueued = false;
let lastSparkle = { x: -999, y: -999 };

function applyTilt() {
    tiltQueued = false;
    if (!pointerPos) return;
    const mx = (pointerPos.x / W) * 2 - 1;
    const my = (pointerPos.y / H) * 2 - 1;
    cardEl.style.transform = `perspective(1000px) rotateX(${(-my * 5).toFixed(2)}deg) rotateY(${(mx * 6).toFixed(2)}deg)`;
    cardEl.style.setProperty('--gx', `${(50 + mx * 45).toFixed(1)}%`);
    cardEl.style.setProperty('--gy', `${(50 + my * 45).toFixed(1)}%`);
    if (starfieldEl) starfieldEl.style.transform = `translate(${(-mx * 12).toFixed(1)}px, ${(-my * 8).toFixed(1)}px)`;
    if (skyLanternBox) skyLanternBox.style.transform = `translate(${(-mx * 24).toFixed(1)}px, ${(-my * 12).toFixed(1)}px)`;
}

window.addEventListener('pointermove', (e) => {
    const dx = e.clientX - lastSparkle.x;
    const dy = e.clientY - lastSparkle.y;
    if (dx * dx + dy * dy >= 64) {
        lastSparkle = { x: e.clientX, y: e.clientY };
        for (let i = 0; i < 2; i++) {
            fx.add(new Spark(e.clientX, e.clientY, rand(-1, 1), rand(-1, 0.5),
                { color: Math.random() < 0.5 ? '#fff6c4' : col(rand(40, 50), 65), decay: rand(0.025, 0.04), gravity: 0.04, size: 1.6, twinkle: true }));
        }
    }

    if (reduceMotion || e.pointerType !== 'mouse') return;
    pointerPos = { x: e.clientX, y: e.clientY };
    if (!tiltQueued) {
        tiltQueued = true;
        requestAnimationFrame(applyTilt);
    }
});

document.documentElement.addEventListener('mouseleave', () => {
    pointerPos = null;
    cardEl.style.transform = '';
    if (starfieldEl) starfieldEl.style.transform = '';
    if (skyLanternBox) skyLanternBox.style.transform = '';
});

// ==================== PHÁO DÂY (treo dưới đèn lồng, chạm để đốt) ====================
const firecrackerStrings = [];

function createFirecrackers() {
    const lanterns = document.querySelectorAll('.lantern-container .lantern');
    [lanterns[0], lanterns[lanterns.length - 1]].forEach((lantern) => {
        if (!lantern) return;
        const str = document.createElement('div');
        str.className = 'firecracker-string';
        str.title = 'Chạm để đốt pháo';
        for (let i = 0; i < 12; i++) {
            ['55deg', '-55deg'].forEach((rot) => {
                const c = document.createElement('span');
                c.className = 'cracker';
                c.style.top = `${i * 16 + 4}px`;
                c.style.setProperty('--rot', rot);
                str.appendChild(c);
            });
        }
        str.addEventListener('click', (e) => {
            e.stopPropagation();
            if (!started) startExperience();
            burstFirecracker(str);
        });
        lantern.appendChild(str);
        firecrackerStrings.push(str);
    });
}

function burstFirecracker(str) {
    if (str.classList.contains('bursting')) return;
    str.classList.add('bursting');
    const crackers = [...str.querySelectorAll('.cracker')].reverse(); // nổ từ dưới lên
    crackers.forEach((c, i) => {
        setTimeout(() => {
            const r = c.getBoundingClientRect();
            const x = r.left + r.width / 2;
            const y = r.top + r.height / 2;
            c.classList.add('popped');
            fx.add(new Flash(x, y, 40, 30));
            for (let k = 0; k < 10; k++) {
                fx.add(new Spark(x, y, rand(-3, 3), rand(-3, 2),
                    { color: pick(['#ffffff', '#ffd700', '#ff5252']), decay: rand(0.05, 0.08), gravity: 0.08, size: 1.6 }));
            }
            for (let k = 0; k < 3; k++) confettiLayer.add(new Confetti(x, y, rand(-3, 3), rand(-4, 0), '#d50000'));
            if (i % 2 === 0) confettiLayer.add(new Smoke(x, y));
            SFX.pop(panOf(x));
        }, i * 55 + rand(0, 25));
    });
    setTimeout(() => {
        crackers.forEach((c) => c.classList.remove('popped'));
        str.classList.remove('bursting');
    }, crackers.length * 55 + 6000);
}

// ==================== LÌ XÌ ====================
const WISHES = [
    'Năm mới sức khỏe dồi dào, vạn sự như ý',
    'Tiền vào như nước, tiền ra nhỏ giọt',
    'Công thành danh toại, thăng tiến vượt bậc',
    'An khang thịnh vượng, phát tài phát lộc',
    'Gia đình hạnh phúc, ấm no sum vầy',
    'Học hành tấn tới, thi đâu đỗ đó',
    'Tình duyên phơi phới, hạnh phúc ngập tràn',
    'Tam dương khai thái, mọi việc hanh thông',
    'Buôn may bán đắt, khách đến nườm nượp',
    'Cười nhiều hơn, lo ít đi, ngủ ngon mỗi tối',
    'Mọi ước mơ đều thành hiện thực',
    'Đi đâu cũng gặp quý nhân phù trợ',
    'Một năm bình an, trọn vẹn yêu thương',
    'Lương tăng vùn vụt, thưởng Tết đầy tay'
];
// Lộc ngẫu nhiên từ 5.000đ đến 50.000đ, làm tròn theo 1.000đ
const LUCKY_MIN = 5000;
const LUCKY_MAX = 50000;
const LUCKY_STEP = 1000;
const formatVND = (n) => `${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.')}đ`;

function randomLucky() {
    const steps = (LUCKY_MAX - LUCKY_MIN) / LUCKY_STEP;
    return LUCKY_MIN + Math.floor(Math.random() * (steps + 1)) * LUCKY_STEP;
}

const lixiModal = document.getElementById('lixi-modal');
const lixiEnvelope = lixiModal.querySelector('.lixi-envelope');
const lixiWish = document.getElementById('lixiWish');
const lixiMoney = document.getElementById('lixiMoney');
let lixiTimer = null;

// ---- Ghi log mỗi lần mở lì xì (Console + Google Sheets nếu có LIXI_LOG_URL) ----
function storageGet(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
}
function storageSet(key, value) {
    try { localStorage.setItem(key, value); } catch (e) { /* bộ nhớ bị chặn */ }
}
// Mã ngẫu nhiên cho mỗi trình duyệt, để phân biệt người xem (không chứa thông tin cá nhân)
function visitorId() {
    let id = storageGet('tetVisitor');
    if (!id) {
        id = Math.random().toString(36).slice(2, 10);
        storageSet('tetVisitor', id);
    }
    return id;
}
// Tên người nhận qua link: index.html?ten=Lan
const viewerName = (params.get('ten') || '').trim().slice(0, 50);

function logLixi(amount, wish, source) {
    const count = (parseInt(storageGet('tetLixiCount'), 10) || 0) + 1;
    storageSet('tetLixiCount', String(count));
    let tz = '';
    try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { /* trình duyệt cũ */ }
    const entry = {
        type: 'lixi',
        amount,
        wish,
        source,
        count,
        name: viewerName,
        visitor: visitorId(),
        device: /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) ? 'Điện thoại' : 'Máy tính',
        tz
    };
    console.info(`[Lì xì] ${viewerName || 'Khách'} mở lần ${count} (${source}): ${formatVND(amount)}`, entry);
    if (!LIXI_LOG_URL) return;
    const body = JSON.stringify(entry);
    // text/plain + no-cors: gửi thẳng tới Apps Script, không bị chặn CORS
    if (window.fetch) {
        fetch(LIXI_LOG_URL, {
            method: 'POST',
            mode: 'no-cors',
            keepalive: true,
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body
        }).catch((err) => console.warn('[Lì xì] Không gửi được log:', err));
    } else {
        // Trình duyệt rất cũ chưa có fetch
        const xhr = new XMLHttpRequest();
        xhr.open('POST', LIXI_LOG_URL, true);
        xhr.setRequestHeader('Content-Type', 'text/plain;charset=utf-8');
        xhr.send(body);
    }
}

function openLixi(source = 'khác') {
    if (lixiModal.classList.contains('show')) return;
    const wish = pick(WISHES);
    const amount = randomLucky();
    lixiWish.textContent = wish;
    lixiMoney.textContent = `🧧 Lộc: ${formatVND(amount)}`;
    try { logLixi(amount, wish, source); } catch (e) { /* lỗi log không được chặn việc mở lì xì */ }
    lixiEnvelope.classList.remove('open');
    lixiModal.classList.add('show');
    clearTimeout(lixiTimer);
    lixiTimer = setTimeout(() => {
        lixiEnvelope.classList.add('open');
        SFX.chime();
        const r = lixiEnvelope.getBoundingClientRect();
        coinBurst(r.left + r.width / 2, r.top + r.height * 0.35, 40);
    }, 700);
}

function closeLixi() {
    clearTimeout(lixiTimer);
    lixiModal.classList.remove('show');
    setTimeout(() => {
        if (!lixiModal.classList.contains('show')) lixiEnvelope.classList.remove('open');
    }, 400);
}

lixiModal.addEventListener('click', (e) => {
    e.stopPropagation();
    if (e.target === lixiModal || e.target.closest('.lixi-close')) closeLixi();
});
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        closeLixi();
        closeThuPhap();
    }
});

// Bao lì xì rơi từ trên trời, chạm để mở
function dropLixi() {
    const el = document.createElement('div');
    el.className = 'falling-lixi';
    el.style.left = `${rand(5, 90)}vw`;
    el.style.animationDuration = `${rand(9, 14)}s`;
    el.innerHTML = '<div class="falling-lixi-inner">Lộc</div>';
    el.firstChild.style.animationDelay = `${-rand(0, 2)}s`;
    el.addEventListener('click', (e) => {
        e.stopPropagation();
        const r = el.getBoundingClientRect();
        sparkleAt(r.left + r.width / 2, r.top + r.height / 2);
        el.remove();
        openLixi('bao rơi');
    });
    el.addEventListener('animationend', (e) => {
        if (e.target === el) el.remove();
    });
    document.body.appendChild(el);
}

let lixiLoopStarted = false;
function startLixiLoop() {
    if (lixiLoopStarted) return;
    lixiLoopStarted = true;
    const loop = () => {
        if (!document.hidden) dropLixi();
        setTimeout(loop, celebrated ? rand(5000, 9000) : rand(12000, 20000));
    };
    setTimeout(loop, 4000);
}

// Chạm vào chú dê: nhảy lên + mở lì xì
const mascotEl = document.getElementById('mascot');
mascotEl.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!started) startExperience();
    restartAnim(mascotEl, 'jump');
    setTimeout(() => openLixi('chú dê'), 450);
});
mascotEl.addEventListener('animationend', (e) => {
    if (e.animationName === 'goatJump') mascotEl.classList.remove('jump');
});

// ==================== ÂM THANH & BẮT ĐẦU ====================
const musicBtn = document.getElementById('musicToggle');
const audio = document.getElementById('bgMusic');
const welcomeOverlay = document.getElementById('welcome-overlay');
const yearText = document.getElementById('yearText');
audio.volume = 0.7;
let soundOn = false;
let started = false;

function setSound(on) {
    soundOn = on;
    SFX.on = on;
    if (on) {
        SFX.init();
        SFX.unlock();
        playMusic();
    } else {
        audio.pause();
    }
    updateMusicUI();
}

// audio.play() trên trình duyệt rất cũ không trả về Promise -> kiểm tra trước khi .catch
function playMusic() {
    try {
        const p = audio.play();
        if (p && p.catch) p.catch((e) => console.log('Playback failed:', e));
    } catch (e) { /* bỏ qua */ }
}

function updateMusicUI() {
    musicBtn.innerHTML = soundOn ? '🔊' : '🔇';
    musicBtn.classList.toggle('playing', soundOn);
}

function startExperience() {
    if (started) return;
    started = true;
    if (welcomeOverlay) {
        welcomeOverlay.classList.add('fade-out');
        setTimeout(() => {
            welcomeOverlay.style.display = 'none';
        }, 800);
    }
    startTyping(celebrated ? TEXT_NEW_YEAR : TEXT_COUNTDOWN);
    setSound(true);
    startLixiLoop();
}

// Typing Effect
let typeInterval = null;
function startTyping(text) {
    const typeElement = document.getElementById('type');
    if (!typeElement) return;

    clearInterval(typeInterval);
    typeElement.innerHTML = '';
    let i = 0;
    typeInterval = setInterval(() => {
        typeElement.innerHTML = text.slice(0, i++);
        if (i > text.length) clearInterval(typeInterval);
    }, 150);
}

// Click anywhere lần đầu: bắt đầu nhạc + chữ
document.addEventListener('click', () => {
    startExperience();
}, { once: true });

// Sau khi bắt đầu: chạm lên bầu trời để bắn pháo hoa đúng chỗ chạm
document.addEventListener('click', (e) => {
    if (!started || e.target.closest('button, .year, .mascot-container, .falling-lixi, .firecracker-string, #lixi-modal, #thuphap-modal, .lunar-cal')) return;
    launchFirework(e.clientX, e.clientY);
});

// Chạm vào chữ 2027 -> pháo hoa chữ
yearText.addEventListener('click', () => {
    if (started) launchTextFirework('2027');
});

musicBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!started) {
        startExperience();
        return;
    }
    setSound(!soundOn);
});

// Nút lời chúc: bắn 3 quả pháo từ vị trí nút
document.querySelectorAll('.wishes .btn').forEach((btn, idx) => {
    btn.addEventListener('click', () => {
        const rect = btn.getBoundingClientRect();
        const shape = ['heart', 'ring', 'willow', 'crossette'][idx % 4];
        for (let i = 0; i < 3; i++) {
            setTimeout(() => launchFirework(rect.left + rect.width / 2 + rand(-120, 120), rand(H * 0.1, H * 0.35), shape), i * 200);
        }
    });
});

// ==================== COUNTDOWN ====================
const daysEl = document.getElementById('days');
const hoursEl = document.getElementById('hours');
const minutesEl = document.getElementById('minutes');
const secondsEl = document.getElementById('seconds');
const countdownWrap = document.getElementById('countdownWrap');
const overlayTimer = document.getElementById('overlayTimer');
const finalBox = document.getElementById('final-countdown');
const finalNumber = document.getElementById('final-number');
const finalSub = document.getElementById('final-sub');
const finalRing = document.getElementById('final-ring');
const flashEl = document.getElementById('screen-flash');
const ypFill = document.getElementById('ypFill');
const ypText = document.getElementById('ypText');

let celebrated = false;
let lastFinal = null;
let countdownTimer = null;

const pad = (n) => String(n).padStart(2, '0');

function restartAnim(el, cls) {
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
}

// Số cuộn lên khi đổi + thanh tiến trình nhỏ dưới mỗi ô
function setBox(el, value, progress) {
    el.parentElement.style.setProperty('--p', progress.toFixed(4));
    if (el.dataset.v === value) return;
    const first = el.dataset.v === undefined;
    el.dataset.v = value;
    el.querySelectorAll('i.out').forEach((n) => n.remove());
    const old = el.querySelector('i');
    const neu = document.createElement('i');
    neu.textContent = value;
    if (old && !first) {
        old.className = 'out';
        old.addEventListener('animationend', () => old.remove(), { once: true });
        neu.className = 'in';
    }
    el.appendChild(neu);
}

function updateYearProgress() {
    const p = Math.min(1, Math.max(0, (Date.now() - yearStart) / yearSpan));
    ypFill.style.width = `${(p * 100).toFixed(3)}%`;
    ypText.textContent = `Năm Bính Ngọ đã qua ${(p * 100).toFixed(5)}%`;
}

function updateCountdown() {
    const diff = targetTime - Date.now();
    const totalSec = Math.ceil(diff / 1000);

    if (totalSec <= 0) {
        celebrate();
        return;
    }

    const d = Math.floor(totalSec / 86400);
    const h = Math.floor((totalSec % 86400) / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;

    setBox(daysEl, pad(d), Math.min(1, d / totalDays));
    setBox(hoursEl, pad(h), h / 24);
    setBox(minutesEl, pad(m), m / 60);
    setBox(secondsEl, pad(s), s / 60);
    updateYearProgress();

    if (overlayTimer) {
        overlayTimer.textContent = d > 0
            ? `Còn ${d} ngày ${pad(h)}:${pad(m)}:${pad(s)}`
            : `Còn ${pad(h)}:${pad(m)}:${pad(s)}`;
    }

    // Phút cuối: ô đếm ngược đổi sang nhịp đỏ rực
    document.body.classList.toggle('final-minute', totalSec <= 60);

    // 10 giây cuối: số lớn giữa màn hình + vòng sóng + nhịp tim
    if (totalSec <= 10) {
        finalBox.classList.add('show');
        if (lastFinal !== totalSec) {
            lastFinal = totalSec;
            finalNumber.textContent = totalSec;
            finalSub.textContent = 'Giao Thừa';
            restartAnim(finalNumber, 'pop');
            restartAnim(finalRing, 'wave');
            SFX.tick();
            fireworkRate = 0.03 + (10 - totalSec) * 0.006; // pháo dày dần
        }
    }
}

function celebrate() {
    if (celebrated) return;
    celebrated = true;
    clearInterval(countdownTimer);

    const isLive = Date.now() - targetTime < 60 * 1000; // vừa đúng Giao Thừa

    document.body.classList.remove('final-minute');
    document.body.classList.add('new-year');
    document.title = '🧧 Chúc Mừng Năm Mới - Tết Đinh Mùi 2027!';
    countdownWrap.classList.add('done');
    if (overlayTimer) overlayTimer.textContent = 'Chúc Mừng Năm Mới!';

    if (started) startTyping(TEXT_NEW_YEAR);
    if (soundOn) playMusic();

    fireworkRate = 0.035;
    if (isLive) {
        // Chớp sáng + rung thẻ + màn hình 2027 + tiếng nổ lớn
        restartAnim(flashEl, 'flash');
        restartAnim(cardEl, 'shake');
        finalBox.classList.add('show', 'celebrate');
        finalNumber.classList.remove('pop');
        finalNumber.textContent = '2027';
        finalSub.textContent = 'Chúc Mừng Năm Mới';
        restartAnim(finalRing, 'wave');
        setTimeout(() => finalBox.classList.remove('show'), 4000);
        SFX.boom(0, true);
        setTimeout(() => SFX.boom(-0.6, true), 250);
        setTimeout(() => SFX.boom(0.6, true), 500);

        // Pháo dây nổ, pháo giấy, mưa xu vàng, mưa lì xì
        firecrackerStrings.forEach((s, i) => setTimeout(() => burstFirecracker(s), i * 250));
        confettiCannons();
        setTimeout(() => coinRain(70), 600);
        for (let i = 0; i < 12; i++) setTimeout(dropLixi, 1500 + i * 500);

        // Pháo hoa rực trời
        finaleUntil = Date.now() + 30000;
        for (let i = 0; i < 10; i++) {
            setTimeout(() => launchFirework(undefined, undefined, SHAPES[i % SHAPES.length]), i * 180);
        }

        // Pháo hoa chữ
        setTimeout(() => launchTextFirework('2027', H * 0.3), 4300);
        setTimeout(() => launchTextFirework('TẾT ĐINH MÙI', H * 0.28), 10500);
        setTimeout(confettiCannons, 10500);
    } else {
        finalBox.classList.remove('show');
    }
}

// ==================== LỊCH ÂM HÔM NAY + GIỜ VIỆT NAM ====================
const WEEKDAYS = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
const lunarCal = document.getElementById('lunarCal');
const lcHead = document.getElementById('lcHead');
const lcDay = document.getElementById('lcDay');
const lcWeekday = document.getElementById('lcWeekday');
const lcLunarDay = document.getElementById('lcLunarDay');
const lcLunarMonth = document.getElementById('lcLunarMonth');
const lcLunarYear = document.getElementById('lcLunarYear');
const lcCanChi = document.getElementById('lcCanChi');
const lcClock = document.getElementById('lcClock');
const lcNote = document.getElementById('lcNote');
const tzSwitch = document.getElementById('tzSwitch');
const tetTzNote = document.getElementById('tetTzNote');
let calKey = '';

// Ngày giờ hiện tại theo chế độ đang chọn (giờ VN hoặc giờ máy)
function nowParts(t = Date.now()) {
    if (useVNTime) {
        const z = new Date(t + VN_OFFSET_MS);
        return { y: z.getUTCFullYear(), m: z.getUTCMonth() + 1, d: z.getUTCDate(), wd: z.getUTCDay(), hh: z.getUTCHours(), mi: z.getUTCMinutes(), ss: z.getUTCSeconds() };
    }
    const z = new Date(t);
    return { y: z.getFullYear(), m: z.getMonth() + 1, d: z.getDate(), wd: z.getDay(), hh: z.getHours(), mi: z.getMinutes(), ss: z.getSeconds() };
}

function updateTimeNotes() {
    tzSwitch.querySelectorAll('button').forEach((b) => b.classList.toggle('active', (b.dataset.tz === 'vn') === useVNTime));
    if (localIsVN) {
        lcNote.textContent = 'Giờ Việt Nam (UTC+7)';
        tetTzNote.textContent = '';
    } else if (useVNTime) {
        const t = new Date(midnight(2027, 1, 6, true));
        lcNote.textContent = `Giao Thừa ở Việt Nam = ${pad(t.getHours())}:${pad(t.getMinutes())} ngày ${pad(t.getDate())}/${pad(t.getMonth() + 1)} theo giờ máy bạn`;
        tetTzNote.textContent = ' (giờ VN)';
    } else {
        lcNote.textContent = 'Đang đếm theo giờ máy của bạn';
        tetTzNote.textContent = '';
    }
}

function renderCalendar() {
    const p = nowParts();
    lcClock.textContent = `${pad(p.hh)}:${pad(p.mi)}:${pad(p.ss)}`;
    const key = `${p.y}-${p.m}-${p.d}-${useVNTime}`;
    if (key === calKey) return;
    const firstRender = calKey === '';
    calKey = key;

    const l = LunarVN.describe(p.d, p.m, p.y);
    lcHead.textContent = `Tháng ${p.m} · ${p.y}`;
    lcDay.textContent = p.d;
    lcDay.classList.toggle('sunday', p.wd === 0);
    lcWeekday.textContent = WEEKDAYS[p.wd];
    lcLunarDay.textContent = l.day;
    lcLunarMonth.textContent = l.monthName;
    lcLunarYear.textContent = `năm ${l.yearName}`;
    lcCanChi.innerHTML = `<span>Ngày ${l.dayCanChi}</span>${l.monthCanChi ? `<span>Tháng ${l.monthCanChi}</span>` : ''}`;
    lunarCal.title = `Âm lịch hôm nay: ${l.dayName} ${l.monthName} năm ${l.yearName}`;
    updateTimeNotes();
    if (!firstRender) restartAnim(lunarCal, 'flip'); // sang ngày mới: lật tờ lịch
}

function setTimeMode(vn) {
    if (localIsVN || vn === useVNTime) return;
    useVNTime = vn;
    try { localStorage.setItem('tetTz', vn ? 'vn' : 'local'); } catch (e) { /* bộ nhớ bị chặn */ }
    const url = new URL(window.location.href);
    url.searchParams.set('gio', vn ? 'vn' : 'may');
    history.replaceState(null, '', url);

    const wasCelebrated = celebrated;
    computeTargets();
    if (wasCelebrated && targetTime > Date.now()) {
        window.location.reload(); // đã chúc mừng theo giờ cũ nhưng giờ mới chưa tới Giao Thừa
        return;
    }
    lastFinal = null;
    renderCalendar();
    updateTimeNotes();
    if (!celebrated) updateCountdown();
}

tzSwitch.hidden = localIsVN;
tzSwitch.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b) setTimeMode(b.dataset.tz === 'vn');
});

// ==================== XIN CHỮ ÔNG ĐỒ ====================
const CALLIGRAPHY = [
    { w: 'Phúc', m: 'Hạnh phúc, may mắn đong đầy' },
    { w: 'Lộc', m: 'Tài lộc dồi dào, làm ăn phát đạt' },
    { w: 'Thọ', m: 'Sống lâu, sống khỏe, sống vui' },
    { w: 'An', m: 'Bình an, tâm thái an yên' },
    { w: 'Tâm', m: 'Giữ lòng trong sáng, sống tử tế' },
    { w: 'Nhẫn', m: 'Nhẫn nại vượt qua mọi khó khăn' },
    { w: 'Đức', m: 'Tu thân tích đức, phúc để đời sau' },
    { w: 'Trí', m: 'Trí tuệ sáng suốt, học đâu hiểu đó' },
    { w: 'Hiếu', m: 'Hiếu thảo với ông bà, cha mẹ' },
    { w: 'Hòa', m: 'Gia đình hòa thuận, trên dưới một lòng' },
    { w: 'Duyên', m: 'Duyên lành tới, gặp người thương' },
    { w: 'Thành', m: 'Việc gì cũng thành công' },
    { w: 'Tín', m: 'Giữ chữ tín, được người tin yêu' },
    { w: 'Vui', m: 'Cả năm vui vẻ, tiếng cười rộn rã' }
];

const tpModal = document.getElementById('thuphap-modal');
const tpScroll = document.getElementById('tpScroll');
const tpWordStroke = document.getElementById('tpWordStroke');
const tpWordFill = document.getElementById('tpWordFill');
const tpMeaning = document.getElementById('tpMeaning');
let tpLast = -1;
let tpTimers = [];

function clearTpTimers() {
    tpTimers.forEach(clearTimeout);
    tpTimers = [];
}

function writeWord() {
    let i;
    do {
        i = Math.floor(Math.random() * CALLIGRAPHY.length);
    } while (i === tpLast);
    tpLast = i;
    const { w, m } = CALLIGRAPHY[i];
    const size = w.length <= 3 ? 128 : w.length === 4 ? 110 : 94;
    [tpWordStroke, tpWordFill].forEach((t) => {
        t.textContent = w;
        t.setAttribute('font-size', size);
    });
    tpMeaning.textContent = m;
    restartAnim(tpScroll, 'write'); // chạy lại hiệu ứng viết từng nét
    clearTpTimers();
    tpTimers.push(setTimeout(() => SFX.brush(), 100));
    tpTimers.push(setTimeout(() => SFX.stamp(), 3150));
}

function openThuPhap() {
    if (tpModal.classList.contains('show')) return;
    clearTpTimers();
    tpScroll.classList.remove('write', 'unrolled');
    tpModal.classList.add('show');
    tpTimers.push(setTimeout(() => tpScroll.classList.add('unrolled'), 150)); // mở cuộn giấy
    tpTimers.push(setTimeout(writeWord, 1100));                             // rồi mới viết
}

function closeThuPhap() {
    clearTpTimers();
    tpModal.classList.remove('show');
    setTimeout(() => {
        if (!tpModal.classList.contains('show')) tpScroll.classList.remove('write', 'unrolled');
    }, 400);
}

document.getElementById('xinChuBtn').addEventListener('click', () => {
    if (!started) startExperience();
    openThuPhap();
});
tpModal.addEventListener('click', (e) => {
    e.stopPropagation();
    if (e.target.closest('#tpAgain')) writeWord();
    else if (e.target === tpModal || e.target.closest('#tpClose')) closeThuPhap();
});

// ==================== TUYẾT ====================
function createSnow() {
    const snowContainer = document.createElement('div');
    snowContainer.id = 'snow-container';
    document.body.appendChild(snowContainer);

    const snowCount = Math.round((isSmall ? 30 : 50) * QUALITY.particles);
    for (let i = 0; i < snowCount; i++) {
        const snow = document.createElement('div');
        snow.className = 'snow';
        const size = Math.random() * 5 + 2;
        snow.style.width = `${size}px`;
        snow.style.height = `${size}px`;
        snow.style.left = `${Math.random() * 100}vw`;
        snow.style.animationDuration = `${Math.random() * 3 + 2}s`;
        snow.style.animationDelay = `${Math.random() * 2}s`;
        snow.style.opacity = Math.random();
        snowContainer.appendChild(snow);
    }
}

// ==================== KHỞI ĐỘNG ====================
// Safari < 14.1 chưa hỗ trợ "gap" cho flexbox -> thêm class để CSS dùng margin thay thế
(function detectFlexGap() {
    const d = document.createElement('div');
    d.style.cssText = 'display:flex;flex-direction:column;row-gap:1px;position:absolute;visibility:hidden';
    d.appendChild(document.createElement('div'));
    d.appendChild(document.createElement('div'));
    document.body.appendChild(d);
    const ok = d.scrollHeight === 1;
    document.body.removeChild(d);
    if (!ok) document.documentElement.classList.add('no-flexgap');
})();
setQuality(QUALITY.level);

createStarfield();
createSnow();
createSkyLanterns();
createFirecrackers();
for (let i = 0; i < (isSmall ? 14 : 26) * QUALITY.particles; i++) confettiLayer.add(new Blossom());
setTimeout(shootingStar, 1500);

renderCalendar();
setInterval(renderCalendar, 500);

updateCountdown();
countdownTimer = setInterval(updateCountdown, 200);

animate();
