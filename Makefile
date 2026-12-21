PACKAGE_NAME = treestyletab-chrome

.PHONY: all chrome zip dist update_extlib lint format knip fix_locale_errors prepare-test prepare-unit-test test-unit icons check-version set-version

all: chrome zip

chrome:
	cd webextensions && $(MAKE) chrome

zip:
	cd webextensions && $(MAKE) zip

dist: all

icons:
	cd webextensions && $(MAKE) icons

update_extlib:
	cd webextensions && $(MAKE) $@

lint: prepare-test
	cd webextensions && $(MAKE) $@
	cd tests && ../webextensions/node_modules/.bin/eslint . --report-unused-disable-directives
	./webextensions/node_modules/.bin/jsonlint --quiet tests/package.json

format:
	cd webextensions && $(MAKE) $@
	cd tests && ../webextensions/node_modules/.bin/eslint . --report-unused-disable-directives --fix

knip:
	cd webextensions && $(MAKE) $@

fix_locale_errors:
	cd webextensions && $(MAKE) $@

prepare-test:
	cd webextensions && $(MAKE) install_extlib

prepare-unit-test:
	[ -e tests/node_modules/tiny-esm-test-runner ] || (cd tests && npm install)

# Unit tests of internal modules (no browser required)
test-unit: prepare-test prepare-unit-test
	node tests/unit/run.js

# Verify version stays in sync with webextensions/manifest.json (single source of truth)
check-version:
	node webextensions/tools/version.mjs check

# Update extension version across manifest.json, package files, and CHROMEWEBSTORE.md
set-version:
	node webextensions/tools/version.mjs set "$(VERSION)"
