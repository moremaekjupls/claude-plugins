# damir-skills

Маркетплейс плагинов для Claude Code: скиллы и моды Дамира.

## Установка

Репозиторий приватный: получателя нужно добавить коллаборатором на GitHub.

```
/plugin marketplace add <owner>/<repo>
/plugin install dev@damir-skills
```

Остальные плагины ставятся так же, меняется имя перед `@`.

## Плагины

| Плагин | Что внутри |
|---|---|
| `video` | make-better-video, motionmaxxing, remotion-best-practices, remotion-qa, video-shotcraft. Ставить вместе: make-better-video вызывает остальные |
| `design-motion` | apple-design, emil-design-eng, animation-performance, break-ui, choreograph, review-animations, game-feel, refero-design |
| `dev` | predeploy-check, verify-setup, unslop-check, leanrea, find-skills |
| `replica` | replica-recon, replica-diff, replica-entrepreneur |
| `higgsfield` | 8 скиллов Higgsfield |
| `blender` | blender-image-to-3d |
| `deck` | animated-deck |
| `token-calendar`, `slate-theme`, `limits-band`, `stats-plus` | моды интерфейса Claude Code (хуки), работают в десктопном приложении |

## Что нужно снаружи

- Higgsfield: MCP и аккаунт, кредиты тратятся.
- refero-design: Refero MCP (без него работает по встроенным знаниям).
- blender-image-to-3d: Blender и Blender MCP.
- video: полный ffmpeg (не тот, что внутри Remotion), Node и Remotion.
- animated-deck: Python 3.10+, скилл pptx, Chrome с Claude in Chrome для фонов из Gemini.
- make-better-video использует скиллы из других плагинов (`marketing:*`, `postiz`), если они установлены.

## Что убрано

- video-shotcraft: удалены музыка (`assets/audio/bgm`), `demos/`, `gallery/`, `assets/readme/`. Звуковые эффекты остались (Mixkit). Исходник: github.com/Vincentwei1021/video-shotcraft.
- Из личных скиллов вычищены названия клиентов и проектов, пути к базе заметок и абсолютные пути.
- Личными остались вкус и правила автора: `make-better-video/references/channel.md`, `motionmaxxing/taste/verdicts.md`, `deck` (стиль `reference/site.md`). Получателю их стоит переписать под себя.

## Лицензии

Чужие скиллы лежат со своими LICENSE и NOTICE: motionmaxxing (Apache 2.0, внутри GSAP на своей лицензии), video-shotcraft, blender-image-to-3d и game-feel (MIT). Для higgsfield-*, refero-design, apple-design, emil-design-eng, remotion-best-practices лицензий в папках нет: перед публикацией репозитория проверь права. Пока репозиторий приватный и закрытый кругом доверенных людей, это не проблема.
