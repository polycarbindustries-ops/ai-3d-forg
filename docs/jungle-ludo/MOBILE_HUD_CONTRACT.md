# Jungle Ludo Mobile HUD Contract

## jl-066 Portrait hierarchy
Portrait uses one primary game column. Priority: board and current turn; dice/action control; active player and pawn selection; concise last-action feedback; optional help/settings. Secondary information must not cover the board or block the primary action. Compact-height layouts may collapse secondary panels but retain turn, roll and selected-pawn state.

## jl-067 Landscape layout
Landscape uses a two-column compact layout and may use three columns at widths of 900 CSS px or more. The board remains the dominant central surface; side panels must not force horizontal overflow. Layout selection is deterministic from viewport dimensions, not user-agent sniffing.

## jl-068 HUD state mapping
The pure state adapter maps game phase, active player, turn number, busy/connected state and selected token into render-ready controls. Roll is enabled only for an active, connected, idle turn with no selected token. Move is enabled only for an active, connected, idle turn with a selected token. Invalid game state maps to unavailable and disables actions.

## jl-069 Touch and accessibility
Interactive targets must be at least 44 × 44 CSS px, with visible focus, meaningful accessible name, keyboard activation and status announcements. Do not communicate turn ownership or legal state by color alone. The 44 px value is a minimum contract.

## jl-070 Reduced motion and low effects
Reduced motion disables decorative looping and camera shake. Low-effects mode disables particles and camera shake but may preserve essential feedback. These settings are independent deterministic preferences; essential state changes remain perceivable without animation.

## Verification
The unit suite covers orientation, invalid dimensions, action mapping, touch target sizing, accessible names and effect suppression. Helpers are pure contracts; UI wiring remains a separately reviewable integration step.
