name: Auto Update AMFI NAV Data

on:
  workflow_dispatch: # Manual run button ke liye
  schedule:
    # 1st Update: Monday to Saturday — Subah 4:00 AM IST (22:30 UTC Sun-Fri)
    - cron: '30 22 * * 0-5'

    # 2nd Update: Monday to Saturday — Subah 10:30 AM IST (05:00 UTC Mon-Sat)
    - cron: '0 5 * * 1-6'

permissions:
  contents: write

jobs:
  update-nav:
    runs-on: ubuntu-latest

    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Set up Python
        uses: actions/setup-python@v5
        with:
          python-version: '3.11'

      - name: Install dependencies
        run: |
          pip install requests

      - name: Run NAV update script
        run: |
          python update_nav.py

      - name: Commit and push updated nav_data.json
        run: |
          git config --local user.email "github-actions[bot]@github.com"
          git config --local user.name "github-actions[bot]"
          git add nav_data.json
          git diff --quiet && git diff --staged --quiet || (git commit -m "Auto-update NAV data [skip ci]" && git push)
