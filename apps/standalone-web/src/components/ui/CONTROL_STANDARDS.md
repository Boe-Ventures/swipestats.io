# Selection controls

Use `SimpleSelect` for typed string options. Give the trigger an accessible name via a label and matching ID or an ARIA attribute. Use `name` and `required` for plain forms. With a controller, pass its value, change handler, ref, blur handler and error associations. Keep a label for the empty string when it represents a real choice. Use `portalContainer` for a nested overlay that needs its own portal target.

Use the compound Select parts when custom composition requires them. Keep one popup scroller. Verify long labels, keyboard highlights, disabled options, Escape and focus return on a narrow screen.

Use `CheckboxField` for labeled controls with a 44px target. Use `Checkbox` directly for custom layouts with an accessible name. Keep `indeterminate` separate from `checked`. Check label clicks, Space toggling and error descriptions.
