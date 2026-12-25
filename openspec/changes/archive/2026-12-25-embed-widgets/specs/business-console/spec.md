## ADDED Requirements

### Requirement: Websites for the widget

Each venue that is not archived SHALL have a "Widget" page where the owner edits the list of websites that may show it, one per line. A line SHALL be reduced to its origin, and `https://` SHALL be added when no scheme is typed. A line that is no valid website SHALL be refused with a message naming it, keeping what was typed. The page SHALL say that `www.` and other subdomains are listed separately, and that without a website the widget is shown nowhere.

#### Scenario: Add websites

- **WHEN** an owner saves the lines `club.example` and `https://www.club.example/book`
- **THEN** the saved list is `https://club.example` and `https://www.club.example`

#### Scenario: Invalid line

- **WHEN** an owner saves the line `*.club.example`
- **THEN** the page says that this line is not a valid website, keeps the text, and nothing is saved

### Requirement: Widget builder

The "Widget" page SHALL let the owner choose the block, light or dark, an accent color and a corner style, and SHALL show a live preview and the snippet for exactly that choice, with a "Copy" control that confirms the copy. An accent color that cannot be read on the chosen theme SHALL be refused with a message, and the preview and the snippet SHALL keep the last readable one.

#### Scenario: Snippet follows the choice

- **GIVEN** the widget page of venue V
- **WHEN** the owner chooses the block "Next free slots", the dark theme and the round corners
- **THEN** the preview shows that block in that style, and the snippet has V's id and those choices as `data-` attributes

#### Scenario: Unreadable accent

- **WHEN** the owner chooses a pale yellow accent on the light theme
- **THEN** the page says the color is too light to read, and the snippet does not contain it

#### Scenario: Accessible page

- **WHEN** the accessibility check runs on the page
- **THEN** it reports no WCAG 2.1 AA violations

#### Scenario: Venue in review

- **GIVEN** a venue that is not active
- **WHEN** its owner opens the page
- **THEN** the builder works, and the page says visitors see the widget only after the venue is approved
