//! Windows 的「最近使用的文件」。
//!
//! 资源管理器把最近打开过的文件记成 `%APPDATA%\Microsoft\Windows\Recent\*.lnk`，
//! 快捷方式的修改时间近似等于"最近使用"的时间。这里只做一件很小的事：从 .lnk
//! 的 LinkInfo 里取出目标路径（LocalBasePath + 后缀），不碰 Shell 的 COM 接口，
//! 也不依赖额外的 crate。
//!
//! 解析规则（[MS-SHLLINK]）：
//! - 文件头 0x4C 字节，偏移 0x14 是 u32 的 LinkFlags；
//! - bit0 = 有 LinkTargetIDList，bit1 = 有 LinkInfo；
//! - LinkInfo 里 header_size >= 0x24 时才会有 Unicode 版的 LocalBasePath。

use std::path::{Path, PathBuf};

/// 一个最近打开过的文件。
#[derive(Clone, Debug, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RecentFile {
    /// 文件名（带扩展名）。
    pub name: String,
    /// 完整路径。
    pub path: String,
    /// 所在文件夹，界面上显示成一行浅色小字。
    pub folder: String,
    pub size: u64,
    /// 毫秒时间戳（取快捷方式的修改时间）。
    pub modified: i64,
}

const HEADER_SIZE: usize = 0x4C;
const FLAG_HAS_LINK_TARGET_ID_LIST: u32 = 0x1;
const FLAG_HAS_LINK_INFO: u32 = 0x2;
const LINK_INFO_MIN_SIZE: usize = 0x1C;
const LINK_INFO_UNICODE_SIZE: usize = 0x24;

fn u16_at(bytes: &[u8], offset: usize) -> Option<u16> {
    let slice = bytes.get(offset..offset + 2)?;
    Some(u16::from_le_bytes([slice[0], slice[1]]))
}

fn u32_at(bytes: &[u8], offset: usize) -> Option<u32> {
    let slice = bytes.get(offset..offset + 4)?;
    Some(u32::from_le_bytes([slice[0], slice[1], slice[2], slice[3]]))
}

/// 读一个以 0 结尾的 ANSI 字符串。
fn ansi_string(bytes: &[u8], start: usize) -> Option<String> {
    let rest = bytes.get(start..)?;
    let end = rest.iter().position(|byte| *byte == 0)?;
    Some(String::from_utf8_lossy(&rest[..end]).into_owned())
}

/// 读一个以 0 结尾的 UTF-16LE 字符串。
fn wide_string(bytes: &[u8], start: usize) -> Option<String> {
    let rest = bytes.get(start..)?;
    let mut units = Vec::new();
    let mut index = 0;
    while index + 1 < rest.len() {
        let unit = u16::from_le_bytes([rest[index], rest[index + 1]]);
        if unit == 0 {
            return Some(String::from_utf16_lossy(&units));
        }
        units.push(unit);
        index += 2;
    }
    None
}

/// 从 .lnk 的字节里取目标路径；没有 LinkInfo（比如指向 shell 命名空间）时返回 None。
pub fn target_of_shortcut(bytes: &[u8]) -> Option<String> {
    if u32_at(bytes, 0)? != HEADER_SIZE as u32 {
        return None;
    }
    let flags = u32_at(bytes, 0x14)?;
    let mut offset = HEADER_SIZE;

    if flags & FLAG_HAS_LINK_TARGET_ID_LIST != 0 {
        let size = u16_at(bytes, offset)? as usize;
        offset += 2 + size;
    }
    if flags & FLAG_HAS_LINK_INFO == 0 {
        return None;
    }

    let info_start = offset;
    let info_size = u32_at(bytes, info_start)? as usize;
    if info_size < LINK_INFO_MIN_SIZE {
        return None;
    }
    let header_size = u32_at(bytes, info_start + 4)? as usize;
    let local_base = u32_at(bytes, info_start + 16)? as usize;
    let suffix = u32_at(bytes, info_start + 24)? as usize;

    let mut base = if header_size >= LINK_INFO_UNICODE_SIZE {
        let unicode_base = u32_at(bytes, info_start + 28).unwrap_or(0) as usize;
        if unicode_base != 0 {
            wide_string(bytes, info_start + unicode_base)
        } else {
            ansi_string(bytes, info_start + local_base)
        }
    } else {
        ansi_string(bytes, info_start + local_base)
    }?;

    // 后缀是相对于 LocalBasePath 的剩余部分；多数文件这里为空。
    if suffix != 0 {
        let suffix_text = if header_size >= LINK_INFO_UNICODE_SIZE {
            let unicode_suffix = u32_at(bytes, info_start + 32).unwrap_or(0) as usize;
            if unicode_suffix != 0 {
                wide_string(bytes, info_start + unicode_suffix)
            } else {
                ansi_string(bytes, info_start + suffix)
            }
        } else {
            ansi_string(bytes, info_start + suffix)
        };
        if let Some(tail) = suffix_text.filter(|tail| !tail.is_empty()) {
            if !base.ends_with('\\') {
                base.push('\\');
            }
            base.push_str(tail.trim_start_matches('\\'));
        }
    }
    Some(base)
}

/// 最近打开过的文件，最新的在前。`limit` 是希望返回的条数。
pub fn recent_files(limit: usize) -> Vec<RecentFile> {
    let Some(recent_dir) = recent_dir() else {
        return Vec::new();
    };
    let Ok(entries) = std::fs::read_dir(&recent_dir) else {
        return Vec::new();
    };

    let mut shortcuts: Vec<(i64, PathBuf)> = Vec::new();
    for entry in entries.flatten() {
        let path = entry.path();
        if !path
            .extension()
            .is_some_and(|extension| extension.eq_ignore_ascii_case("lnk"))
        {
            continue;
        }
        let Ok(metadata) = entry.metadata() else { continue };
        let modified = metadata
            .modified()
            .ok()
            .and_then(|time| time.duration_since(std::time::UNIX_EPOCH).ok())
            .map(|elapsed| elapsed.as_millis() as i64)
            .unwrap_or(0);
        shortcuts.push((modified, path));
    }
    shortcuts.sort_by(|a, b| b.0.cmp(&a.0));

    let mut out = Vec::new();
    let mut seen = std::collections::HashSet::new();
    for (modified, shortcut) in shortcuts.into_iter().take(limit.saturating_mul(6).max(24)) {
        let Ok(bytes) = std::fs::read(&shortcut) else {
            continue;
        };
        let Some(target) = target_of_shortcut(&bytes) else {
            continue;
        };
        let path = PathBuf::from(&target);
        let Ok(metadata) = std::fs::metadata(&path) else {
            continue;
        };
        if !metadata.is_file() {
            continue;
        }
        if !seen.insert(target.to_lowercase()) {
            continue;
        }
        let name = path
            .file_name()
            .map(|name| name.to_string_lossy().into_owned())
            .unwrap_or_else(|| target.clone());
        let folder = path
            .parent()
            .map(|parent| parent.to_string_lossy().into_owned())
            .unwrap_or_default();
        out.push(RecentFile {
            name,
            path: target,
            folder,
            size: metadata.len(),
            modified,
        });
        if out.len() >= limit {
            break;
        }
    }
    out
}

fn recent_dir() -> Option<PathBuf> {
    // FOLDERID_Recent 的默认位置；用 APPDATA 拼出来，避免引入 Shell 依赖。
    let appdata = std::env::var_os("APPDATA")?;
    let dir = Path::new(&appdata).join("Microsoft\\Windows\\Recent");
    dir.is_dir().then_some(dir)
}

#[cfg(test)]
mod tests {
    use super::*;

    /// 造一个最小可用的 .lnk：只有 LinkInfo（Unicode 路径）。
    fn shortcut_with_unicode_path(path: &str) -> Vec<u8> {
        let mut bytes = vec![0u8; HEADER_SIZE];
        bytes[0..4].copy_from_slice(&(HEADER_SIZE as u32).to_le_bytes());
        bytes[0x14..0x18].copy_from_slice(&FLAG_HAS_LINK_INFO.to_le_bytes());

        let unicode_base = LINK_INFO_UNICODE_SIZE;
        let mut encoded: Vec<u8> = path
            .encode_utf16()
            .flat_map(|unit| unit.to_le_bytes())
            .collect();
        encoded.extend_from_slice(&[0, 0]);

        let info_size = unicode_base + encoded.len();
        let mut info = vec![0u8; unicode_base];
        info[0..4].copy_from_slice(&(info_size as u32).to_le_bytes());
        info[4..8].copy_from_slice(&(LINK_INFO_UNICODE_SIZE as u32).to_le_bytes());
        info[28..32].copy_from_slice(&(unicode_base as u32).to_le_bytes());
        info.extend_from_slice(&encoded);

        bytes.extend_from_slice(&info);
        bytes
    }

    #[test]
    fn reads_a_unicode_local_base_path() {
        let bytes = shortcut_with_unicode_path(r"C:\Users\me\Documents\报告.pdf");
        assert_eq!(
            target_of_shortcut(&bytes).as_deref(),
            Some(r"C:\Users\me\Documents\报告.pdf")
        );
    }

    #[test]
    fn a_shortcut_without_link_info_yields_nothing() {
        let mut bytes = vec![0u8; HEADER_SIZE];
        bytes[0..4].copy_from_slice(&(HEADER_SIZE as u32).to_le_bytes());
        assert_eq!(target_of_shortcut(&bytes), None);
    }

    #[test]
    fn a_truncated_file_is_not_a_panic() {
        assert_eq!(target_of_shortcut(&[]), None);
        assert_eq!(target_of_shortcut(&[0x4c, 0, 0, 0]), None);
        let bytes = shortcut_with_unicode_path(r"C:\x.txt");
        for cut in 0..bytes.len() {
            let _ = target_of_shortcut(&bytes[..cut]);
        }
    }

    /// 手动核对用：读本机真实的 Recent 目录，看看解析出来的路径对不对。
    /// `cargo test -p firthmail-desktop recent_files -- --ignored --nocapture`
    #[test]
    #[ignore]
    fn reads_this_machines_recent_folder() {
        let files = recent_files(6);
        println!("found {} recent files", files.len());
        for file in &files {
            println!("  {}  ({})  {}", file.name, file.folder, file.size);
        }
        assert!(!files.is_empty(), "no recent files parsed");
    }
}
