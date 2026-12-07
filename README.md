# Claude plugins for designers

Plugins for Claude Code (the **Code** tab of the Claude desktop app).

| Plugin | What it does |
| --- | --- |
| [PSD Adapt](plugins/psd-adapt) | Adapt one master Photoshop file into many ad sizes, with Claude and Photoshop on your Mac. |

## Set up PSD Adapt

In the Claude desktop app, open the **Code** tab, pick any folder, and send Claude:

```
Set up PSD Adapt for me by following https://raw.githubusercontent.com/rocketium/rocketium-claude-plugins/main/plugins/psd-adapt/SETUP.md
```

Claude checks your Mac and Photoshop, installs the plugin, tests that it can talk to Photoshop, shows you how to use it, and tells you when everything is ready. Prefer to do it by hand? See the [PSD Adapt README](plugins/psd-adapt#install).

## Add this marketplace yourself

```bash
claude plugin marketplace add rocketium/rocketium-claude-plugins
claude plugin install psd-adapt@rocketium-claude-plugins
```

## Licence

MIT. See [LICENSE](LICENSE).
