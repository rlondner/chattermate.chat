PYTHON        := py -3.12
BACKEND_DIR   := backend
FRONTEND_DIR  := frontend
VENV_PY       := $(BACKEND_DIR)/venv/Scripts/python
VENV_PIP      := $(BACKEND_DIR)/venv/Scripts/pip

.PHONY: help \
	backend-venv backend-install backend-migrate backend-dev backend-test backend-clean \
	knowledge-processor knowledge-processor-logs \
	frontend-install frontend-dev frontend-test frontend-build frontend-build-widget frontend-build-webclient frontend-clean \
	docker-up docker-down docker-logs-backend docker-logs-knowledge-processor \
	setup clean

help:
	@echo "Backend:"
	@echo "  make backend-venv               create backend/venv with Python 3.12"
	@echo "  make backend-install            install backend requirements into venv"
	@echo "  make backend-migrate            run alembic migrations"
	@echo "  make backend-dev                run the FastAPI dev server (uvicorn --reload)"
	@echo "  make backend-test               run backend pytest suite"
	@echo "  make backend-clean              remove backend/venv"
	@echo ""
	@echo "Knowledge processor worker:"
	@echo "  make knowledge-processor        run the knowledge ingestion / FAQ worker natively"
	@echo "  make knowledge-processor-logs   tail the dockerized knowledge_processor logs"
	@echo ""
	@echo "Frontend:"
	@echo "  make frontend-install           npm install"
	@echo "  make frontend-dev                npm run dev (http://localhost:5173)"
	@echo "  make frontend-test               npm run test:unit"
	@echo "  make frontend-build              npm run build"
	@echo "  make frontend-build-widget       npm run build:widget"
	@echo "  make frontend-build-webclient    npm run build:webclient"
	@echo "  make frontend-clean              remove frontend/node_modules"
	@echo ""
	@echo "Docker (full stack):"
	@echo "  make docker-up                  docker compose up --build"
	@echo "  make docker-down                docker compose down"
	@echo "  make docker-logs-backend        tail backend container logs"
	@echo ""
	@echo "  make setup                      backend-venv + backend-install + frontend-install"
	@echo "  make clean                      backend-clean + frontend-clean"

# ---- Backend -----------------------------------------------------------

backend-venv:
	cd $(BACKEND_DIR) && $(PYTHON) -m venv venv

backend-install:
	$(VENV_PIP) install -r $(BACKEND_DIR)/requirements.txt

backend-migrate:
	cd $(BACKEND_DIR) && ../$(VENV_PY) -m alembic upgrade head

backend-dev:
	cd $(BACKEND_DIR) && ../$(VENV_PY) -m uvicorn app.main:app --reload --port 8000

backend-test:
	cd $(BACKEND_DIR) && ../$(VENV_PY) -m pytest tests/

backend-clean:
	rm -rf $(BACKEND_DIR)/venv

# ---- Knowledge processor worker ----------------------------------------

knowledge-processor:
	cd $(BACKEND_DIR) && ../$(VENV_PY) -m app.workers.run_knowledge_processor

knowledge-processor-logs:
	docker compose logs -f knowledge_processor

# ---- Frontend ------------------------------------------------------------

frontend-install:
	cd $(FRONTEND_DIR) && npm install

frontend-dev:
	cd $(FRONTEND_DIR) && npm run dev

frontend-test:
	cd $(FRONTEND_DIR) && npm run test:unit

frontend-build:
	cd $(FRONTEND_DIR) && npm run build

frontend-build-widget:
	cd $(FRONTEND_DIR) && npm run build:widget

frontend-build-webclient:
	cd $(FRONTEND_DIR) && npm run build:webclient

frontend-clean:
	rm -rf $(FRONTEND_DIR)/node_modules

# ---- Docker (full stack) -------------------------------------------------

docker-up:
	docker compose up --build

docker-down:
	docker compose down

docker-logs-backend:
	docker compose logs -f backend

# ---- Aggregate ------------------------------------------------------------

setup: backend-venv backend-install frontend-install

clean: backend-clean frontend-clean
