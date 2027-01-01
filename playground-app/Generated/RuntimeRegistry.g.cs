
namespace Acai.Playground.Web;

internal static class RuntimeRegistry
{
    public static string[] Tags { get; } =
    [
        "v0.1.0",
        "v0.2.0-beta.1",
    ];

    public static string Run(string tag, string source, string input) => tag switch
    {
        "v0.1.0" => Acai.Playground.Runtime.Version_v0_1_0.Runner.Run(source, input),
        "v0.2.0-beta.1" => Acai.Playground.Runtime.Version_v0_2_0_beta_1.Runner.Run(source, input),
        _ => throw new InvalidOperationException($"No browser runtime is registered for release '{tag}'.")
    };
}
