# R2R_Stacking_Analysis — dev entry points
UV ?= uv
BACKEND := backend
FRONTEND := frontend

.PHONY: gen gen-stacker inspect api web serve test build install hooks e2e

install: hooks
	cd $(BACKEND) && $(UV) sync
	cd $(FRONTEND) && npm install

hooks:
	git config core.hooksPath scripts/hooks

gen:
	cd $(BACKEND) && $(UV) run python ../scripts/gen_synthetic.py

gen-stacker:
	cd $(BACKEND) && $(UV) run python ../scripts/gen_stacker_like.py

# read-only check of real files: make inspect FILES="path/a.zip path/b.csv"
inspect:
	cd $(BACKEND) && $(UV) run python -m barshape.inspect $(abspath $(FILES))

api:
	cd $(BACKEND) && $(UV) run uvicorn app.main:app --reload --port 8000

# one port, no Node at run time: API under /api + frontend/dist (build it first, here or elsewhere)
serve:
	cd $(BACKEND) && $(UV) run uvicorn app.web:app --port 8000

web:
	cd $(FRONTEND) && npm run dev

test:
	cd $(BACKEND) && $(UV) run pytest -q
	cd $(FRONTEND) && npm test

# browser tests (Playwright, local Chrome): fixture dataset + API :8011 + Vite :5181
e2e:
	cd $(FRONTEND) && npm run e2e

build:
	cd $(FRONTEND) && npm run build
