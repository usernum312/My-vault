---
cssclasses:
  - invert-banner
  - invert-dark
  - metadata-no-actions
  - rm-lk-ln
banner: https://images.pexels.com/photos/5386754/pexels-photo-5386754.jpeg
icon: lucide-calendar-cog
Categories:
  - "[[001 Dashboards|MOC]]"
link pages:
  - "[[Daily Planner]]"
  - "[[Quests]]"
---
## Days
```base
views:
  - type: cards
    name: Active Days
    filters:
      and:
        - file.inFolder("003 Daily/001 Active Diaries")
    sort:
      - property: file.name
        direction: DESC
    cardSize: 220
    image: note.banner
    imageAspectRatio: 0.5
  - type: cards
    name: All Days
    filters:
      or:
        - file.inFolder("003 Daily/001 Active Diaries")
        - file.inFolder("003 Daily/002 Archived Diaries")
    sort:
      - property: file.name
        direction: DESC
    image: note.banner
    cardSize: 220
    imageAspectRatio: 0.5

```
### Diaries
```base
views:
  - type: table
    name: Table
    filters:
      and:
        - file.folder.contains("Diaries log")

```
### Learn
```base
views:
  - type: table
    name: Table
    filters:
      and:
        - file.folder.startsWith("002 Notes/002 Lessons/Log")

```
### Learn by old exp
![[Learn from old experiences]]