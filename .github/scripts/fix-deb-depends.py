"""把 .deb 的 Depends 里 Debian 13 已改名的包修正好，并去掉重复项。

用法：python3 fix-deb-depends.py <control 文件>

Tauri 默认写的依赖是 `libgtk-3-0`，Debian 13（trixie）做了 64 位 time_t 迁移，
包名变成 `libgtk-3-0t64`；同时配置里显式给的依赖会和默认值拼在一起出现重复。
"""

import re
import sys

RENAMES = {
    "libgtk-3-0": "libgtk-3-0t64",
}


def main(path: str) -> None:
    with open(path, encoding="utf-8") as handle:
        lines = handle.read().splitlines()

    fixed_lines = []
    for line in lines:
        if line.startswith("Depends:"):
            declared = [dep.strip() for dep in line[len("Depends:") :].split(",") if dep.strip()]
            unique = []
            for dep in declared:
                name = RENAMES.get(dep, dep)
                if name not in unique:
                    unique.append(name)
            line = "Depends: " + ", ".join(unique)
        fixed_lines.append(line)

    with open(path, "w", encoding="utf-8", newline="\n") as handle:
        handle.write("\n".join(fixed_lines) + "\n")
    print("Depends fixed")


if __name__ == "__main__":
    main(sys.argv[1])
