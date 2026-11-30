# Actions menu under the sheet

**Symptom:** In **Editar mascota**, opening the actions menu and tapping **Eliminar mascota** did nothing useful: the menu closed and no confirmation appeared.

**Cause:** The menu portal painted at `z-[70]` and every bottom sheet at `z-[80]`. A real pointer never reached the menu item, so the tap landed on the form behind it and the outside-click handler closed the menu.

**Prevention:** The actions menu is the topmost transient layer (`z-[100]`), above sheets and confirmations. `reglasDiseno.test.ts` checks the order of those layers.

**PR:** Not opened.
