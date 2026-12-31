//! Read-only GridCraft WebAssembly bindings for OctoSpace.
//!
//! Opens `.xlsx`, `.xlsm`, `.xls`, `.xlsb`, `.ods`, and `.csv` workbooks,
//! recalculates formulas with `gridcraft-calc`, formats cell values with
//! `gridcraft-numfmt`, and serves paginated cell grids plus Markdown export.
#![forbid(unsafe_code)]

use gridcraft_calc::Calc;
use gridcraft_core::{CellRef, Value};
use gridcraft_model::{HAlign, Visibility, Workbook};
use gridcraft_numfmt::{NumberFormat, format_value};
use serde::Serialize;
use wasm_bindgen::prelude::*;

const MAX_ROWS: usize = 100_000;
const MAX_COLS: usize = 200;

#[derive(Serialize)]
struct OpenSummary {
    sheets: Vec<SheetSummary>,
    truncated: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct SheetSummary {
    name: String,
    rows: usize,
    cols: usize,
    formula_count: usize,
    error_count: usize,
    hidden: bool,
    row_offset: usize,
    column_offset: usize,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct PagePayload {
    rows: Vec<Vec<Option<CellPayload>>>,
    start: usize,
    total: usize,
    cols: usize,
    truncated: bool,
    row_offset: usize,
    column_offset: usize,
}

#[derive(Serialize)]
struct CellPayload {
    /// Formatted display text.
    d: String,
    /// Formula string (starting with `=`), if present.
    #[serde(skip_serializing_if = "Option::is_none")]
    f: Option<String>,
    /// Value kind: `n` number, `s` string, `b` bool, `e` error.
    k: &'static str,
    /// Bold font hint.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    b: bool,
    /// Horizontal alignment hint: `l`, `c`, `r`.
    #[serde(skip_serializing_if = "Option::is_none")]
    a: Option<&'static str>,
}

struct SheetBounds {
    min_row: u32,
    min_col: u32,
    rows: usize,
    cols: usize,
    formula_count: usize,
    error_count: usize,
    truncated: bool,
}

#[wasm_bindgen]
pub struct SheetBook {
    wb: Workbook,
    bounds: Vec<SheetBounds>,
}

#[wasm_bindgen]
impl SheetBook {
    #[wasm_bindgen(constructor)]
    pub fn open(bytes: &[u8], name: &str) -> Result<SheetBook, String> {
        let ext = name
            .rsplit('.')
            .next()
            .map(str::to_ascii_lowercase)
            .unwrap_or_default();

        let mut wb = match ext.as_str() {
            "xls" => gridcraft_xlsx::read_xls(bytes).map_err(|e| e.to_string())?.0,
            "xlsb" => gridcraft_xlsx::read_xlsb(bytes).map_err(|e| e.to_string())?.0,
            "ods" => gridcraft_xlsx::read_ods(bytes).map_err(|e| e.to_string())?.0,
            "csv" | "tsv" => {
                gridcraft_xlsx::read_csv(bytes, &Default::default()).map_err(|e| e.to_string())?
            }
            _ => gridcraft_xlsx::read_xlsx(bytes).map_err(|e| e.to_string())?.0,
        };

        if wb.sheets.is_empty() {
            return Err("Workbook contains no sheets".into());
        }

        let mut calc = Calc::new();
        calc.recalc_all(&mut wb);

        let bounds = wb
            .sheets
            .iter()
            .map(|sheet| compute_bounds(sheet))
            .collect();

        Ok(SheetBook { wb, bounds })
    }

    pub fn summaries_json(&self) -> Result<String, String> {
        let mut any_truncated = false;
        let sheets: Vec<SheetSummary> = self
            .wb
            .sheets
            .iter()
            .zip(self.bounds.iter())
            .map(|(sheet, b)| {
                any_truncated |= b.truncated;
                SheetSummary {
                    name: sheet.name.clone(),
                    rows: b.rows,
                    cols: b.cols,
                    formula_count: b.formula_count,
                    error_count: b.error_count,
                    hidden: !matches!(sheet.visibility, Visibility::Visible),
                    row_offset: b.min_row as usize,
                    column_offset: b.min_col as usize,
                }
            })
            .collect();
        serde_json::to_string(&OpenSummary {
            sheets,
            truncated: any_truncated,
        })
        .map_err(|e| e.to_string())
    }

    pub fn page_json(
        &self,
        sheet_idx: usize,
        start_row: usize,
        limit: usize,
    ) -> Result<String, String> {
        let sheet = self
            .wb
            .sheets
            .get(sheet_idx)
            .ok_or_else(|| "Unknown worksheet".to_string())?;
        let b = &self.bounds[sheet_idx];
        let limit = limit.clamp(1, 200);
        let start = start_row.min(b.rows);
        let end = (start + limit).min(b.rows);
        let mut rows = Vec::with_capacity(end.saturating_sub(start));

        for rel_r in start..end {
            let abs_r = b.min_row + rel_r as u32;
            let mut row = Vec::with_capacity(b.cols);
            for rel_c in 0..b.cols {
                let abs_c = b.min_col + rel_c as u32;
                let cell_ref = CellRef::new(abs_r, abs_c);
                row.push(format_cell_payload(&self.wb, sheet, cell_ref));
            }
            rows.push(row);
        }

        serde_json::to_string(&PagePayload {
            rows,
            start,
            total: b.rows,
            cols: b.cols,
            truncated: b.truncated,
            row_offset: b.min_row as usize,
            column_offset: b.min_col as usize,
        })
        .map_err(|e| e.to_string())
    }

    pub fn markdown(&self, sheet_idx: usize, max_rows: usize) -> Result<String, String> {
        let sheet = self
            .wb
            .sheets
            .get(sheet_idx)
            .ok_or_else(|| "Unknown worksheet".to_string())?;
        let b = &self.bounds[sheet_idx];
        if b.rows == 0 || b.cols == 0 {
            return Ok(String::new());
        }
        let row_limit = b.rows.min(max_rows.clamp(1, 2_000));
        let col_limit = b.cols.min(64);
        let mut lines = Vec::with_capacity(row_limit + 1);

        for rel_r in 0..row_limit {
            let abs_r = b.min_row + rel_r as u32;
            let mut cols = Vec::with_capacity(col_limit);
            for rel_c in 0..col_limit {
                let abs_c = b.min_col + rel_c as u32;
                let text = format_cell_payload(&self.wb, sheet, CellRef::new(abs_r, abs_c))
                    .map(|c| c.d)
                    .unwrap_or_default()
                    .replace('|', "\\|")
                    .replace(['\r', '\n'], " ");
                cols.push(text);
            }
            lines.push(format!("| {} |", cols.join(" | ")));
            if rel_r == 0 {
                let sep = vec!["---"; col_limit].join(" | ");
                lines.push(format!("| {sep} |"));
            }
        }
        Ok(lines.join("\n"))
    }
}

fn compute_bounds(sheet: &gridcraft_model::Sheet) -> SheetBounds {
    let mut min_row = u32::MAX;
    let mut max_row = 0u32;
    let mut min_col = u32::MAX;
    let mut max_col = 0u32;
    let mut has_any = false;
    let mut formula_count = 0usize;
    let mut error_count = 0usize;

    for (cell_ref, cell) in sheet.cells.iter() {
        if cell.formula.is_some() {
            formula_count += 1;
        }
        if matches!(cell.value, Value::Error(_)) {
            error_count += 1;
        }
        if !cell.has_content() && !sheet.spill.contains_key(&cell_ref) {
            continue;
        }
        has_any = true;
        min_row = min_row.min(cell_ref.row);
        max_row = max_row.max(cell_ref.row);
        min_col = min_col.min(cell_ref.col);
        max_col = max_col.max(cell_ref.col);
    }

    for &cell_ref in sheet.spill.keys() {
        has_any = true;
        min_row = min_row.min(cell_ref.row);
        max_row = max_row.max(cell_ref.row);
        min_col = min_col.min(cell_ref.col);
        max_col = max_col.max(cell_ref.col);
    }

    if !has_any {
        return SheetBounds {
            min_row: 0,
            min_col: 0,
            rows: 0,
            cols: 0,
            formula_count,
            error_count,
            truncated: false,
        };
    }

    let raw_rows = (max_row - min_row) as usize + 1;
    let raw_cols = (max_col - min_col) as usize + 1;
    let truncated = raw_rows > MAX_ROWS || raw_cols > MAX_COLS;
    SheetBounds {
        min_row,
        min_col,
        rows: raw_rows.min(MAX_ROWS),
        cols: raw_cols.min(MAX_COLS),
        formula_count,
        error_count,
        truncated,
    }
}

fn format_cell_payload(
    wb: &Workbook,
    sheet: &gridcraft_model::Sheet,
    cell_ref: CellRef,
) -> Option<CellPayload> {
    let cell = sheet.cell(cell_ref);
    let spilled = sheet.spill.get(&cell_ref);
    let value = match (cell, spilled) {
        (Some(c), _) if !matches!(c.value, Value::Empty) => &c.value,
        (_, Some(v)) if !matches!(v, Value::Empty) => v,
        (Some(c), _) if c.formula.is_some() => &c.value,
        _ => return None,
    };

    let style_id = sheet.inherited_style_id(cell_ref);
    let style = wb.styles.get(style_id);
    let fmt_code = style.num_fmt.as_str();
    let fmt = if fmt_code.is_empty() || fmt_code.eq_ignore_ascii_case("General") {
        NumberFormat::general()
    } else {
        NumberFormat::parse_cached(fmt_code)
    };
    let display = format_value(value, &fmt, wb.date_system).text;
    let formula = cell.and_then(|c| c.formula.as_ref().map(|f| format!("={}", f.text)));
    let kind = match value {
        Value::Number(_) => "n",
        Value::Bool(_) => "b",
        Value::Error(_) => "e",
        _ => "s",
    };
    let align = match style.align.h {
        HAlign::Right => Some("r"),
        HAlign::Center => Some("c"),
        HAlign::Left => Some("l"),
        HAlign::General => match value {
            Value::Number(_) => Some("r"),
            Value::Bool(_) | Value::Error(_) => Some("c"),
            _ => None,
        },
        _ => None,
    };

    Some(CellPayload {
        d: display,
        f: formula,
        k: kind,
        b: style.font.bold,
        a: align,
    })
}
