# R2R_Stacking_Analysis — dev entry points
UV ?= uv
BACKEND := backend
FRONTEND := frontend
# ports.json: web 8010 / api 8011 (work PC), e2e 18010 / 18011
API_PORT := $(or $(shell python3 -c "import json; print(json.load(open('ports.json'))['api'])" 2>/dev/null),8011)

.PHONY: lint gen fixtures gen-stacker inspect api web serve test build install hooks e2e bundle db-env db-up db-down db-seed push-ci

install: hooks
	cd $(BACKEND) && $(UV) sync
	cd $(FRONTEND) && npm install

hooks:
	git config core.hooksPath scripts/hooks

gen:
	cd $(BACKEND) && $(UV) run python ../scripts/gen_synthetic.py

fixtures:
	cd $(BACKEND) && $(UV) run python ../scripts/gen_company_like.py

gen-stacker:
	cd $(BACKEND) && $(UV) run python ../scripts/gen_stacker_like.py

# read-only check of real files: make inspect FILES="path/a.zip path/b.csv"
inspect:
	cd $(BACKEND) && $(UV) run python -m barshape.inspect $(abspath $(FILES))

api:
	cd $(BACKEND) && $(UV) run uvicorn app.main:app --reload --host 127.0.0.1 --port $(API_PORT)

# no Node at run time: frontend/dist (build it first) + API, ports from ports.json (= run.sh without arguments)
serve:
	cd $(BACKEND) && $(UV) run python -m app.serve

# release zip: source + frontend/dist + run.bat/run.sh + .vscode → release/ (REF=v0.3.1 for an older tag)
REF ?= HEAD
bundle:
	cd $(BACKEND) && $(UV) run python ../scripts/make_bundle.py --ref $(REF) $(if $(VERSION),--version $(VERSION),) $(if $(OFFLINE),--offline,)

web:
	cd $(FRONTEND) && npm run dev

# PYTHONWARNDEFAULTENCODING: text I/O without an explicit encoding fails the tests on any OS
test:
	cd $(BACKEND) && PYTHONWARNDEFAULTENCODING=1 $(UV) run pytest -q
	cd $(FRONTEND) && npm test

lint:
	cd $(BACKEND) && $(UV) run ruff check barshape app tests ../scripts
	cd $(FRONTEND) && npm run lint

# browser tests (Playwright, local Chrome): fixture dataset + API :18011 + Vite :18010 (ports.json e2e_*)
e2e:
	cd $(FRONTEND) && npm run e2e

build:
	cd $(FRONTEND) && npm run build

# test SQL Server (Docker, test only — never bundled): SA password in docker/.env (git-ignored)
DB_COMPOSE := docker compose --env-file docker/.env -f docker/compose.yml
db-env:
	python3 scripts/docker_env.py

db-up: db-env
	$(DB_COMPOSE) up -d --wait

db-down:
	$(DB_COMPOSE) down

db-seed:
	cd $(BACKEND) && $(UV) run python ../scripts/seed_mssql.py


# O10: push, then wait for this commit's CI run and fail when it is not green (the step after every bundle)
push-ci:
	git push
	@sleep 5
	@run=$$(gh run list -b $$(git rev-parse --abbrev-ref HEAD) -c $$(git rev-parse HEAD) -L 1 --json databaseId -q '.[0].databaseId'); \
	  if [ -z "$$run" ]; then echo "CI run not found for $$(git rev-parse --short HEAD)"; exit 1; fi; \
	  gh run watch $$run --exit-status >/dev/null && echo "CI green: $$run" || { echo "CI failed: $$run"; exit 1; }
