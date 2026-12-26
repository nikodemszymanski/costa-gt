"use strict";
// Use exactly one model and one set of shaders for the page and the film.
const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { Script } = require("node:vm");
const file = (...names) => path.join(__dirname, ...names);
const read = (name) => fs.readFileSync(file("src", name), "utf8").replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
const { nazwa, silnik:names } = JSON.parse(fs.readFileSync(file("projekt.json"), "utf8").replace(/^\uFEFF/, ""));
if (typeof nazwa !== "string" || !nazwa.trim()) throw Error("Brak nazwy w projekt.json");
const literal = JSON.stringify(nazwa).replaceAll("<", "\\u003c");
const escaped = nazwa.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;").replaceAll("'", "&#39;");
if (!Array.isArray(names)||!names.every(name=>/^[a-z-]+$/.test(name))) throw Error("Niepoprawna lista modułów 3D");
const core = names.map(name => read(name + ".js")).join("\n;\n");
// Recreate the route-dependent closures together, including the GLSL constants.
const engine = "globalThis.N3DTitle = " + literal + ";\nfunction loadRoute(id){globalThis.routeId=id;\n" + core + "\n}\nloadRoute(0);";
const fir = "globalThis.FirData=" + JSON.stringify(JSON.parse(fs.readFileSync(file("drzewa","jodly.json"),"utf8"))).replaceAll("<","\\u003c") + ";";
const js = [fir,read("las.js"),engine, read("dzwiek.js"), read("widoki.js"), read("odtwarzacz.js")].join("\n;\n");
new Script(js, { filename: "silnik.js" });
if (/<\/script\b/i.test(js)) throw Error("Kod zawiera znacznik końca skryptu.");
const template = read("scena.html");
if (template.split("<!--SILNIK-->").length !== 2) throw Error("Brak jednoznacznego miejsca na kod silnika.");
const html = template.replaceAll("{{nazwa}}", () => escaped)
  .replace("<!--SILNIK-->", () => "<script>\n" + js + "\n</script>");
fs.writeFileSync(file("index.html"), html);
// The preview is also self-contained and can be opened directly over file://.
fs.writeFileSync(file("Jezioro-Lume.html"), html.replace("<body", '<body data-start="4"'));
console.log("SHA-256 modułów 3D", createHash("sha256").update(core).digest("hex"));
console.log(file("index.html"));
