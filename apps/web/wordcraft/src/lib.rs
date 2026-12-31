//! Read-only WordCraft WebAssembly bindings for OctoSpace.
//!
//! Opens `.docx`, `.docm`, `.doc`, `.odt`, and `.rtf` documents, computes
//! paginated Word layout with `wordcraft-layout`, rasterizes pages with
//! `wordcraft-render` (`vello_cpu`), and extracts clean plain text.
#![forbid(unsafe_code)]

use wasm_bindgen::{Clamped, prelude::*};
use wordcraft_doc::{Document, SectionProps};
use wordcraft_fonts::FontDb;
use wordcraft_layout::{DocLayout, LayoutCache, LayoutOptions};
use wordcraft_render::{RenderOptions, Rendered};

const MAX_PAGES: usize = 500;
const MAX_RENDER_SIDE: u32 = 2560;
const MAX_RENDER_PIXELS: f64 = 4_194_304.0;

#[wasm_bindgen]
pub fn add_font(name: &str, data: &[u8]) {
    let _ = FontDb::global().install_font(name, data);
}

#[wasm_bindgen]
pub struct WordDoc {
    doc: Document,
    layout: DocLayout,
}

#[wasm_bindgen]
impl WordDoc {
    #[wasm_bindgen(constructor)]
    pub fn open(bytes: &[u8], name: &str) -> Result<WordDoc, String> {
        let ext = name
            .rsplit('.')
            .next()
            .map(str::to_ascii_lowercase)
            .unwrap_or_default();

        let doc = match ext.as_str() {
            "docx" | "docm" | "dotx" | "dotm" => {
                wordcraft_docx::read(bytes).map_err(|e| e.to_string())?
            }
            "doc" | "dot" => wordcraft_docbin::read(bytes).map_err(|e| e.to_string())?,
            "xml" => wordcraft_docx::read_xml(bytes).map_err(|e| e.to_string())?,
            other => wordcraft_formats::import_on(other, bytes, &SectionProps::default())
                .ok_or_else(|| format!("Unsupported Word format `.{other}`"))??,
        };

        for face in wordcraft_docx::embedded_fonts(&doc) {
            let _ = FontDb::global().install_font(&face.name, &face.data);
        }

        let mut cache = LayoutCache::default();
        let layout = wordcraft_layout::layout(&doc, &mut cache, &LayoutOptions::default());
        if layout.pages.is_empty() || layout.pages.len() > MAX_PAGES {
            return Err("Unsupported page count".into());
        }

        Ok(WordDoc { doc, layout })
    }

    #[wasm_bindgen(getter)]
    pub fn count(&self) -> usize {
        self.layout.pages.len()
    }

    pub fn page_aspect(&self, page: usize) -> f64 {
        self.layout
            .pages
            .get(page)
            .map(|p| {
                if p.w > 0.0 && p.h > 0.0 {
                    f64::from(p.w) / f64::from(p.h)
                } else {
                    8.5 / 11.0
                }
            })
            .unwrap_or(8.5 / 11.0)
    }

    pub fn plain_text(&self) -> String {
        let bytes = wordcraft_formats::txt::export(&self.doc);
        String::from_utf8_lossy(&bytes).replace("\r\n", "\n")
    }

    pub fn draw(&self, page: usize, width: u32) -> Result<WordFrame, String> {
        let pg = self
            .layout
            .pages
            .get(page)
            .ok_or_else(|| "Invalid page number".to_string())?;
        if !(1..=MAX_RENDER_SIDE).contains(&width) {
            return Err("Invalid render width".into());
        }
        let pw = f64::from(pg.w.max(1.0));
        let ph = f64::from(pg.h.max(1.0));
        let scale = (f64::from(width) / pw)
            .min(f64::from(MAX_RENDER_SIDE) / ph)
            .min((MAX_RENDER_PIXELS / (pw * ph)).sqrt()) as f32;
        let rendered =
            wordcraft_render::render_page(&self.doc, pg, scale.max(0.2), &RenderOptions::default());
        Ok(WordFrame(rendered))
    }
}

#[wasm_bindgen]
pub struct WordFrame(Rendered);

#[wasm_bindgen]
impl WordFrame {
    #[wasm_bindgen(getter)]
    pub fn width(&self) -> u32 {
        self.0.width
    }

    #[wasm_bindgen(getter)]
    pub fn height(&self) -> u32 {
        self.0.height
    }

    pub fn pixels(self) -> Clamped<Vec<u8>> {
        Clamped(self.0.to_straight())
    }
}
