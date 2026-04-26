// ===== CONSTANTS =====
const BACKGROUND = "#272727";
const FOREGROUND = "#ffffff";
const LINE_COLOR = "#ffffff";
const faceColors = [
    "#ff000089", // front
    "#76c44587", // back
    "#0000ff7d", // bottom
    "#ffff0095", // top
    "#ff00ff5b", // right
    "#00ffff82", // left
];

// ===== COORDINATE MAPPING =====
function toCoord(d)   { return (d) / 100; }

// ===== SCENE DATA =====
let vsDisplay = [
    {x:25, y:25, z:25},
    {x:-25, y:25, z:25},
    {x:-25, y:-25, z:25},
    {x:25, y:-25, z:25},

    {x:25, y:25, z:-25},
    {x:-25, y:25, z:-25},
    {x:-25, y:-25, z:-25},
    {x:25, y:-25, z:-25},
];
let ls = [
    [0,1,2,3,0],
    [4,5,6,7,4],
    [2,6],
    [1,5],
    [3,7],
    [0,4],
];

// Fixed face topology for colour shading
const fsDef = [
    [0,1,2,3],
    [4,5,6,7],
    [0,1,5,4],
    [2,3,7,6],
    [1,2,6,5],
    [0,3,7,4],
];

function get3DVerts() {
    return vsDisplay.map(v => ({
        x: toCoord(v.x),
        y: toCoord(v.y),
        z: toCoord(v.z),
    }));
}

// ===== CANVAS / IMAGE SETUP =====
const bgImage = new Image();
bgImage.src = "square-image.jpg";

const canvas = document.getElementById("game");
const ctx    = canvas.getContext("2d");

// Match canvas dimensions to the rendered image element
function syncCanvasToImage() {
    const imgEl = document.getElementById("bg_image");
    if (imgEl && imgEl.naturalWidth > 0) {
        const r = imgEl.getBoundingClientRect();
        canvas.width  = r.height;
        canvas.height = r.height;
    } else {
        // Fallback: fill the parent
        const parent = document.getElementById("parent");
        const r = parent.getBoundingClientRect();
        canvas.width  = 800;
        canvas.height = 800;
    }
}

bgImage.onload = syncCanvasToImage;
document.getElementById("bg_image").addEventListener("load", syncCanvasToImage);
window.addEventListener("load",   syncCanvasToImage);
window.addEventListener("resize", syncCanvasToImage);

// ===== 3D MATH =====
function rotate_xz({x,y,z}, a) {
    const c = Math.cos(a), s = Math.sin(a);
    return { x: x*c - z*s, y, z: x*s + z*c };
}
function rotate_yz({x,y,z}, a) {
    const c = Math.cos(a), s = Math.sin(a);
    return { x, y: y*c - z*s, z: y*s + z*c };
}
function translate_z({x,y,z}, dz){ 
    return { x, y, z: z+dz }; 
}
function project({x,y,z}){ 
    return { x: x/z, y: y/z }; 
}

function screen(p) {
    return {
        x: (p.x + 1) / 2 * canvas.width,
        y: (1 - (p.y + 1) / 2) * canvas.height,
    };
}

function xform(v, aY, aX, dz) {
    return translate_z(rotate_yz(rotate_xz(v, aY), aX), dz);
}

// ===== DRAW HELPERS =====
function clear() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (bgImage.complete && bgImage.naturalWidth > 0) {
        ctx.drawImage(bgImage, 0, 0, canvas.width, canvas.height);
    } else {
        ctx.fillStyle = BACKGROUND;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
}

function drawPoint({x, y}) {
    ctx.fillStyle = FOREGROUND;
    ctx.beginPath();
    ctx.arc(x, y, 10, 0, Math.PI * 2);
    ctx.fill();
}

function drawLine(p1, p2) {
    ctx.lineWidth   = 3;
    ctx.strokeStyle = LINE_COLOR;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();
}

function drawFace(pts, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.fill();
}

// ===== ANIMATION STATE =====
const fps  = 60;
let dz     = 1;
let angleX = 0;
let angleY = 0;
let isDragging = false;
let lastX = 0, lastY = 0;

let showPoints = true;
let showLines  = true;
let showColor  = true;

// ===== INPUT — MOUSE =====
const hint = document.getElementById("hint");

canvas.addEventListener("mouseenter", () => { hint.style.display = "block"; });
canvas.addEventListener("mouseleave", () => { hint.style.display = "none";  });
canvas.addEventListener("mousedown",  (e) => {
    isDragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
});
canvas.addEventListener("mousemove", (e) => {
    hint.style.left = (e.clientX) + "px";
    hint.style.top  = (e.clientY) + "px";
});
window.addEventListener("mouseup",   () => { isDragging = false; });
window.addEventListener("mousemove", (e) => {
    if (!isDragging) return;
    hint.style.display = "none";
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    angleY += dx * 0.01;
    angleX += dy * 0.01;
});

// ===== INPUT — TOUCH =====
canvas.addEventListener("touchstart", (e) => {
    isDragging = true;
    lastX = e.touches[0].clientX;
    lastY = e.touches[0].clientY;
}, { passive: true });
canvas.addEventListener("touchmove", (e) => {
    if (!isDragging) return;
    const dx = e.touches[0].clientX - lastX;
    const dy = e.touches[0].clientY - lastY;
    lastX = e.touches[0].clientX;
    lastY = e.touches[0].clientY;
    angleY += dx * 0.01;
    angleX += dy * 0.01;
}, { passive: true });
canvas.addEventListener("touchend", () => { isDragging = false; });

// ===== RENDER LOOP =====
function frame() {
    const dt = 1 / fps;
    clear();

    const vs  = get3DVerts();
    const tp  = v => screen(project(xform(v, angleY, angleX, dz)));

    if (showPoints) {
        for (const v of vs) drawPoint(tp(v));
    }

    if (showLines) {
        for (const f of ls) {
            if (!f.every(i => i >= 0 && i < vs.length)) continue;
            for (let i = 0; i < f.length-1; i++) {
                drawLine(tp(vs[f[i]]), tp(vs[f[i+1]]));
            }
        }
    }

    if (showColor) {
        const valid = fsDef.filter(f => f.every(i => i < vs.length));
        const depth = valid.map((f, fi) => {
            const t = f.map(i => xform(vs[i], angleY, angleX, dz));
            return { fi, t, avgZ: t.reduce((s,v) => s+v.z, 0)/f.length };
        });
        depth.sort((a,b) => b.avgZ - a.avgZ);
        for (const obj of depth) {
            drawFace(obj.t.map(v => screen(project(v))), faceColors[obj.fi % faceColors.length]);
        }
    }

    if (!isDragging) {
        angleX += (0 - angleX) * (5 * dt);
        angleY += Math.PI * dt / 5;
    }

    setTimeout(frame, 1000 / fps);
}

setTimeout(frame, 100);

// ===========================
//* ===== CUSTOMIZE PANEL =====
// ===========================

// ---- Validation ----

function isValidDisplayVal(val) {
    const n = Number(val);
    return !isNaN(n) && n >= -40 && n <= 40;
}

// Returns array of human-readable error strings for a line's index array.
function lineErrors(indices) {
    const errs = [];
    for (const i of indices) {
        if (!Number.isInteger(i))    { errs.push(`"${i}" is not an integer`); continue; }
        if (i < 0)                   { errs.push(`index ${i} < 0`); continue; }
        if (i >= vsDisplay.length)   { errs.push(`index ${i} out of range (max ${vsDisplay.length - 1})`); }
    }
    return errs;
}

// ---- Vertex rendering ----

function renderVertexList() {
    const list = document.getElementById("vertex_list");
    list.innerHTML = "";

    vsDisplay.forEach((v, idx) => {
        const row = document.createElement("div");
        row.className = "vertex_row";

        // Index label
        const idxSpan = document.createElement("span");
        idxSpan.className   = "vertex_index";
        idxSpan.textContent = idx;
        row.appendChild(idxSpan);

        // x / y / z inputs
        for (const coord of ["x","y","z"]) {
            const inp   = document.createElement("input");
            inp.type    = "number";
            inp.min     = "-40";
            inp.max     = "40";
            inp.step    = "0.5";
            inp.value   = v[coord];
            inp.dataset.idx   = idx;
            inp.dataset.coord = coord;

            inp.addEventListener("input", () => {
                inp.classList.toggle("error", !isValidDisplayVal(inp.value));
            });
            inp.addEventListener("change", () => updateVertex(inp));
            row.appendChild(inp);
        }

        // Delete button
        const del       = document.createElement("button");
        del.className   = "icon_btn delete_btn";
        del.title       = "Delete vertex";
        del.innerHTML   = "&#128465;";
        del.addEventListener("click", () => deleteVertex(idx));
        row.appendChild(del);

        list.appendChild(row);
    });
}

function updateVertex(input) {
    const idx   = parseInt(input.dataset.idx);
    const coord = input.dataset.coord;
    const val   = parseFloat(input.value);

    if (!isValidDisplayVal(val)) { input.classList.add("error"); return; }
    input.classList.remove("error");
    vsDisplay[idx][coord] = val;
    renderLinesList(); // error badges may change
}

function addVertex() {
    vsDisplay.push({ x:0, y:0, z:0 });
    renderVertexList();
    renderLinesList();
}

function deleteVertex(idx) {
    if (vsDisplay.length <= 1) { alert("Cannot delete the last vertex."); return; }
    vsDisplay.splice(idx, 1);

    // Remap line indices: drop references to deleted vertex, shift those above it
    ls = ls
        .map(f => f.filter(i => i !== idx).map(i => i > idx ? i-1 : i))
        .filter(f => f.length >= 2);

    renderVertexList();
    renderLinesList();
}

// ---- Lines rendering ----

let addLineFormOpen = false;
let savedLineInput  = "";

function renderLinesList() {
    const list = document.getElementById("lines_list");

    // Preserve any text the user was typing
    const existing = document.getElementById("new_line_input");
    if (existing) savedLineInput = existing.value;

    list.innerHTML = "";

    ls.forEach((f, idx) => {
        const errs     = lineErrors(f);
        const hasError = errs.length > 0;

        const row       = document.createElement("div");
        row.className   = "line_row" + (hasError ? " has_error" : "");

        // Arrow text
        const textSpan       = document.createElement("span");
        textSpan.className   = "line_text";
        textSpan.innerHTML   = f
            .map(i => `<span>${i}</span>`)
            .join('<span class="line_arrow"> &#8594; </span>');

        // Inline error badge
        if (hasError) {
            const tag       = document.createElement("span");
            tag.className   = "error_tag";
            tag.title       = errs.join("\n");
            tag.textContent = "⚠ " + errs[0] + (errs.length > 1 ? ` (+${errs.length-1})` : "");
            textSpan.appendChild(tag);
        }

        // Delete button
        const del       = document.createElement("button");
        del.className   = "icon_btn delete_btn";
        del.title       = "Delete line";
        del.innerHTML   = "&#128465;";
        del.addEventListener("click", () => deleteLine(idx));

        row.appendChild(textSpan);
        row.appendChild(del);
        list.appendChild(row);
    });

    if (addLineFormOpen) _buildAddLineForm(list);
}

function deleteLine(idx) {
    ls.splice(idx, 1);
    renderLinesList();
}

function showAddLineForm() {
    addLineFormOpen = true;
    savedLineInput  = "";
    const list = document.getElementById("lines_list");
    const old  = list.querySelector(".add_line_form");
    if (old) old.remove();
    _buildAddLineForm(list);
    document.getElementById("new_line_input")?.focus();
}

function _buildAddLineForm(list) {
    const form       = document.createElement("div");
    form.className   = "add_line_form";
    form.innerHTML   = `
        <label>Enter vertex indices (space / comma / arrow separated):</label>
        <input
            type="text"
            id="new_line_input"
            placeholder="e.g.  0 1 2 3  or  0,4  or  1→5"
            value="${escHtml(savedLineInput)}"
            autocomplete="off"
        >
        <div class="form_error" id="line_form_error"></div>
        <div class="form_actions">
            <button class="btn_cancel" onclick="cancelAddLine()">Cancel</button>
            <button class="btn_confirm" onclick="confirmAddLine()">Add</button>
        </div>
    `;
    list.appendChild(form);

    form.querySelector("#new_line_input").addEventListener("keydown", (e) => {
        if (e.key === "Enter")  { e.preventDefault(); confirmAddLine(); }
        if (e.key === "Escape") { e.preventDefault(); cancelAddLine();  }
    });
}

function cancelAddLine() {
    addLineFormOpen = false;
    savedLineInput  = "";
    const form = document.querySelector(".add_line_form");
    if (form) form.remove();
}

function confirmAddLine() {
    const input = document.getElementById("new_line_input");
    if (!input) return;

    const raw = input.value.trim();
    if (!raw) { setFormError("Please enter vertex indices."); return; }

    const parts   = raw.split(/[\s,→>]+/).filter(Boolean);
    const indices = parts.map(p => parseInt(p, 10));

    if (indices.some(isNaN)) {
        setFormError("Invalid input — use integer indices only.");
        input.classList.add("error");
        return;
    }
    if (indices.length < 2) {
        setFormError("A line needs at least 2 vertex indices.");
        return;
    }

    const errs = lineErrors(indices);
    ls.push(indices);         // always add…
    addLineFormOpen = false;
    savedLineInput  = "";

    if (errs.length > 0) {
        // …but warn user and highlight in list
        renderLinesList();
        // Brief flash message in the (now-gone) form would be lost — use console/alert instead:
        console.warn("Line added with errors:", errs.join("; "));
    } else {
        renderLinesList();
    }
}

function setFormError(msg) {
    const el = document.getElementById("line_form_error");
    if (el) el.textContent = msg;
}

// ---- Toggle ----

function toggleFeature(feature) {
    if (feature === "points") {
        showPoints = !showPoints;
        document.getElementById("btn_points").classList.toggle("active", showPoints);
    } else if (feature === "lines") {
        showLines = !showLines;
        document.getElementById("btn_lines").classList.toggle("active", showLines);
    } else if (feature === "color") {
        showColor = !showColor;
        document.getElementById("btn_color").classList.toggle("active", showColor);
    }
}

// ---- Utility ----

function escHtml(str) {
    return str
        .replace(/&/g,"&amp;")
        .replace(/</g,"&lt;")
        .replace(/>/g,"&gt;")
        .replace(/"/g,"&quot;");
}

// ===== BOOT =====
renderVertexList();
renderLinesList();