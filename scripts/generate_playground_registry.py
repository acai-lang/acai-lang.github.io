#!/usr/bin/env python3
"""Generate statically linked interpreter source for published Acai releases."""

import argparse
import pathlib
import re
import urllib.error
import urllib.request


SITE_ROOT = pathlib.Path(__file__).resolve().parent.parent
RUNTIME_ROOT = SITE_ROOT / "playground" / "runtimes"
REGISTRY_PATH = SITE_ROOT / "playground-app" / "Generated" / "RuntimeRegistry.g.cs"
ASSET_NAME = "Acai.Playground.Runtime.dll"
LANGUAGE_ROOT = "https://raw.githubusercontent.com/acai-lang/acai-language"


def identifier(tag):
    value = re.sub(r"[^A-Za-z0-9_]", "_", tag)
    if not value or value[0].isdigit():
        value = f"v_{value}"
    return f"Version_{value}"


def read_source(tag, path):
    url = f"{LANGUAGE_ROOT}/{tag}/{path}"
    request = urllib.request.Request(url, headers={"User-Agent": "acai-playground-source-sync"})
    try:
        with urllib.request.urlopen(request, timeout=45) as response:
            return response.read().decode("utf-8").replace("\r\n", "\n")
    except urllib.error.HTTPError as error:
        raise RuntimeError(f"GitHub returned HTTP {error.code} for {url}") from error
    except urllib.error.URLError as error:
        raise RuntimeError(f"Could not fetch {url}: {error.reason}") from error


def versioned_source(source, namespace, path):
    source, replacements = re.subn(
        r"namespace\s+Acai\.src\s*;",
        f"namespace Acai.Playground.Runtime.{namespace};",
        source,
        count=1,
    )
    if replacements != 1:
        raise RuntimeError(f"Could not rewrite the Acai.src namespace in {path}")
    return source.replace("output ?? Console.Out", "output ?? TextWriter.Null").replace(
        "input ?? Console.In", "input ?? TextReader.Null"
    )


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--parser-source", type=pathlib.Path)
    args = parser.parse_args()

    parser_source = (
        args.parser_source.read_text(encoding="utf-8")
        if args.parser_source
        else read_source("main", "src/Parser.cs")
    )
    runtimes = sorted(path for path in RUNTIME_ROOT.glob(f"*/{ASSET_NAME}"))
    (RUNTIME_ROOT / "PlaygroundRuntimes.props").unlink(missing_ok=True)
    for runtime in runtimes:
        for obsolete in runtime.parent.glob("Acai.Playground.Runtime_*.dll"):
            obsolete.unlink()
    registry = [
        "",
        "namespace Acai.Playground.Web;",
        "",
        "internal static class RuntimeRegistry",
        "{",
        "    public static string[] Tags { get; } =",
        "    [",
    ]
    registry_runs = []
    for runtime in runtimes:
        tag = runtime.parent.name
        if not re.fullmatch(r"[A-Za-z0-9._-]+", tag):
            raise RuntimeError(f"Unexpected runtime tag format: {tag!r}")
        namespace = identifier(tag)
        version_root = runtime.parent
        sources = {
            "Parser.cs": versioned_source(parser_source, namespace, "src/Parser.cs"),
            "Lexer.cs": versioned_source(read_source(tag, "src/Lexer.cs"), namespace, "src/Lexer.cs"),
            "Token.cs": versioned_source(read_source(tag, "src/Token.cs"), namespace, "src/Token.cs"),
            "Runner.cs": f"""using System.Text;

namespace Acai.Playground.Runtime.{namespace};

public static class Runner
{{
    public static string Run(string source, string input)
    {{
        using var output = new StringWriter();
        try
        {{
            var tokens = new Lexer(source).Tokenize();
            new Parser(tokens, maxExecutionSteps: 50_000, maxParserDepth: 128, output: output, input: new StringReader(input)).ParseAndExecute();
            return $"{{Convert.ToBase64String(Encoding.UTF8.GetBytes(output.ToString()))}}.";
        }}
        catch (Exception exception)
        {{
            return $"{{Convert.ToBase64String(Encoding.UTF8.GetBytes(output.ToString()))}}.{{Convert.ToBase64String(Encoding.UTF8.GetBytes(exception.Message))}}";
        }}
    }}
}}
""",
        }
        (version_root / "Runtime.cs").unlink(missing_ok=True)
        for name, source in sources.items():
            (version_root / name).write_text(source, encoding="utf-8")
        registry.append(f'        "{tag}",')
        registry_runs.append(f'        "{tag}" => Acai.Playground.Runtime.{namespace}.Runner.Run(source, input),')

    registry.extend(
        [
            "    ];",
            "",
            "    public static string Run(string tag, string source, string input) => tag switch",
            "    {",
        ]
    )
    registry.extend(registry_runs)
    registry.extend(
        [
            '        _ => throw new InvalidOperationException($"No browser runtime is registered for release \'{tag}\'.")',
            "    };",
            "}",
            "",
        ]
    )
    REGISTRY_PATH.parent.mkdir(parents=True, exist_ok=True)
    REGISTRY_PATH.write_text("\n".join(registry), encoding="utf-8")
    print(f"Generated statically linked runtimes for {len(runtimes)} releases.")


if __name__ == "__main__":
    main()
