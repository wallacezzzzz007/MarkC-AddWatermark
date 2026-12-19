use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportSelectedRequest {
    pub source_path: String,
    #[serde(default)]
    pub mode: ExportMode,
    #[serde(default)]
    pub watermark: Option<WatermarkExport>,
    #[serde(default)]
    pub watermarks: Vec<WatermarkExport>,
    #[serde(default)]
    pub output_rules: OutputRules,
    #[serde(default = "default_index")]
    pub index: usize,
}

#[derive(Debug, Clone, Copy, Default, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "kebab-case")]
pub enum ExportMode {
    #[default]
    Watermark,
    Border,
}

impl ExportMode {
    pub fn file_label(self) -> &'static str {
        match self {
            Self::Watermark => "watermark",
            Self::Border => "border",
        }
    }

    pub fn default_folder(self) -> &'static str {
        match self {
            Self::Watermark => "Watermark export",
            Self::Border => "Border export",
        }
    }
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WatermarkExport {
    #[serde(default = "default_visible")]
    pub visible: bool,
    pub text: String,
    #[serde(default = "default_font_family")]
    pub font_family: String,
    #[serde(default)]
    pub thickness_percent: f32,
    pub color: String,
    pub opacity: f32,
    #[serde(default)]
    pub font_size_px: f32,
    #[serde(default)]
    pub font_size_mode: WatermarkSizeMode,
    pub font_size_percent: f32,
    #[serde(default)]
    pub rotation_degrees: f32,
    pub x: f32,
    pub y: f32,
    pub anchor: WatermarkAnchor,
}

#[derive(Debug, Clone, Default, Deserialize, PartialEq)]
#[serde(rename_all = "kebab-case")]
pub enum WatermarkSizeMode {
    #[default]
    Fixed,
    Relative,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum WatermarkAnchor {
    TopLeft,
    TopCenter,
    TopRight,
    CenterLeft,
    BottomCenter,
    BottomLeft,
    BottomRight,
    Center,
    CenterRight,
    Custom,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportResult {
    pub source_path: String,
    pub output_path: String,
    pub width: u32,
    pub height: u32,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BatchExportRequest {
    pub source_paths: Vec<String>,
    #[serde(default)]
    pub mode: ExportMode,
    #[serde(default)]
    pub watermark: Option<WatermarkExport>,
    #[serde(default)]
    pub watermarks: Vec<WatermarkExport>,
    pub output_rules: OutputRules,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BatchExportResult {
    pub completed: usize,
    pub failed: usize,
    pub results: Vec<BatchExportItemResult>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BatchExportProgressEvent {
    pub mode: ExportMode,
    pub completed: usize,
    pub total: usize,
    pub current_path: Option<String>,
    pub latest: Option<BatchExportItemResult>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BatchExportItemResult {
    pub source_path: String,
    pub output_path: Option<String>,
    pub width: Option<u32>,
    pub height: Option<u32>,
    pub success: bool,
    pub error: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OutputRules {
    #[serde(default)]
    pub output_folder: Option<String>,
    #[serde(default)]
    pub naming_rule: NamingRule,
    #[serde(default = "default_custom_prefix")]
    pub custom_prefix: String,
    #[serde(default)]
    pub metadata_policy: MetadataPolicy,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub canvas_border: CanvasBorder,
}

impl Default for OutputRules {
    fn default() -> Self {
        Self {
            output_folder: None,
            naming_rule: NamingRule::NameWatermark,
            custom_prefix: default_custom_prefix(),
            metadata_policy: MetadataPolicy::ClearDescription,
            description: String::new(),
            canvas_border: CanvasBorder::default(),
        }
    }
}

#[derive(Debug, Clone, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct CanvasBorder {
    pub enabled: bool,
    pub ratio_width: u32,
    pub ratio_height: u32,
    pub color: String,
    pub alignment: CanvasAlignment,
}

impl Default for CanvasBorder {
    fn default() -> Self {
        Self {
            enabled: false,
            ratio_width: 2,
            ratio_height: 1,
            color: "#ffffff".into(),
            alignment: CanvasAlignment::Center,
        }
    }
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum CanvasAlignment {
    Start,
    Center,
    End,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum NamingRule {
    NameWatermark,
    WatermarkName,
    WatermarkIndex,
    CustomPrefixIndex,
}

impl Default for NamingRule {
    fn default() -> Self {
        Self::NameWatermark
    }
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum MetadataPolicy {
    ClearDescription,
    RewriteDescription,
    Preserve,
}

impl Default for MetadataPolicy {
    fn default() -> Self {
        Self::ClearDescription
    }
}

fn default_custom_prefix() -> String {
    "watermark".to_string()
}

fn default_visible() -> bool {
    true
}

impl WatermarkExport {
    pub fn is_renderable(&self) -> bool {
        self.visible && !self.text.trim().is_empty()
    }
}

impl Default for WatermarkExport {
    fn default() -> Self {
        Self {
            visible: true,
            text: String::new(),
            font_family: default_font_family(),
            thickness_percent: 0.0,
            color: "#ffffff".to_string(),
            opacity: 1.0,
            font_size_px: 0.0,
            font_size_mode: WatermarkSizeMode::Fixed,
            font_size_percent: 3.2,
            rotation_degrees: 0.0,
            x: 0.5,
            y: 0.5,
            anchor: WatermarkAnchor::Center,
        }
    }
}

fn default_font_family() -> String {
    "Arial".to_string()
}

fn default_index() -> usize {
    1
}
