//! Read-only DeckCraft bindings. One worker owns one open document and its fonts.
#![forbid(unsafe_code)]

use deckcraft_anim::{ShowState, Timeline};
use deckcraft_fonts::FontDb;
use deckcraft_model::Presentation;
use deckcraft_render::{Image, RenderOpts, ShapeState};
use wasm_bindgen::{Clamped, prelude::*};

#[wasm_bindgen]
pub struct Deck(Presentation);

#[wasm_bindgen]
impl Deck {
    #[wasm_bindgen(constructor)]
    pub fn open(bytes: &[u8]) -> Result<Deck, String> {
        let doc = deckcraft_pptx::import(bytes).map_err(|e| e.to_string())?;
        if !(1..=500).contains(&doc.slides.len()) {
            return Err("Unsupported slide count".into());
        }
        let size = &doc.slide_size;
        if !(size.width > 0.0 && size.height > 0.0 && (size.width / size.height).is_finite()) {
            return Err("Invalid page size".into());
        }

        let mut installed = std::collections::HashSet::new();
        for face in &doc.embedded_fonts {
            for id in face.faces().into_iter().flatten() {
                if installed.insert(id)
                    && let Some(part) = doc.media(id)
                    && let Some(data) = deckcraft_fonts::embedded_sfnt(&part.data)
                {
                    FontDb::global().add_font(data.to_vec());
                }
            }
        }
        Ok(Deck(doc))
    }

    pub fn add_font(&self, data: Vec<u8>) {
        FontDb::global().add_font(data);
    }

    #[wasm_bindgen(getter)]
    pub fn count(&self) -> usize {
        self.0.slides.len()
    }

    #[wasm_bindgen(getter)]
    pub fn aspect(&self) -> f64 {
        self.0.slide_size.width / self.0.slide_size.height
    }

    pub fn order(&self) -> Vec<u32> {
        deckcraft_anim::show_order(&self.0)
            .into_iter()
            .map(|i| i as u32)
            .collect()
    }

    pub fn looping(&self) -> bool {
        deckcraft_anim::looping(&self.0)
    }

    pub fn clicks(&self, slide: usize) -> usize {
        if self.0.show.without_animation {
            return 0;
        }
        let timeline = ShowState::timeline(&self.0, slide);
        timeline
            .steps()
            .saturating_sub(usize::from(timeline.step_is_auto(0)))
    }

    pub fn delay_ms(&self, slide: usize) -> Option<f64> {
        if !self.0.show.use_timings {
            return None;
        }
        let transition = self.0.slides[slide].transition.as_ref()?;
        transition.advance_after_ms.map(|ms| ms as f64)
    }

    /// The opening frame includes automatic entrances, before the first click.
    pub fn draw(&self, slide: usize, width: u32, step: usize) -> Result<Frame, String> {
        if slide >= self.count() || !(1..=2560).contains(&width) {
            return Err("Invalid slide or width".into());
        }
        let scale = (f64::from(width) / self.0.slide_size.width)
            .min(2560.0 / self.0.slide_size.height)
            .min((4_194_304.0 / (self.0.slide_size.width * self.0.slide_size.height)).sqrt());
        let timeline = (!self.0.show.without_animation
            && !self.0.slides[slide].animations.is_empty())
        .then(|| ShowState::timeline(&self.0, slide));
        let state = timeline.as_ref().map(|tl| build_state(tl, step));
        let options = RenderOpts {
            scale,
            state: state.as_ref().map(|f| f as &_),
            ..RenderOpts::default()
        };
        Ok(Frame(deckcraft_render::render_slide(
            &self.0, slide, &options,
        )))
    }
}

// DeckCraft tracks paragraphs independently of the enclosing shape. Resolve both
// at the end of the current build, as Quick Deck does for its presentation view.
fn build_state(
    timeline: &Timeline,
    clicks: usize,
) -> impl Fn(deckcraft_model::ShapeId) -> ShapeState + '_ {
    let (index, time) = (clicks + usize::from(timeline.step_is_auto(0)))
        .checked_sub(1)
        .map(|i| (i, timeline.step_duration(i) + 1.0))
        .unwrap_or((0, 0.0));
    move |id| {
        let state = |paragraph| timeline.state(id, paragraph, index, time);
        ShapeState {
            paras: timeline
                .paragraph_targets(id)
                .into_iter()
                .map(|p| (p, state(Some(p)).into()))
                .collect(),
            ..state(None).into()
        }
    }
}

#[wasm_bindgen]
pub struct Frame(Image);

#[wasm_bindgen]
impl Frame {
    #[wasm_bindgen(getter)]
    pub fn width(&self) -> u32 {
        self.0.width
    }

    #[wasm_bindgen(getter)]
    pub fn height(&self) -> u32 {
        self.0.height
    }

    // Slides have an opaque background. Move the RGBA buffer out once.
    pub fn pixels(self) -> Clamped<Vec<u8>> {
        Clamped(self.0.pixels)
    }
}
