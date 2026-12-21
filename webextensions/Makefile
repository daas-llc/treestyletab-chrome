NPM_MOD_DIR := $(CURDIR)/node_modules
NPM_BIN_DIR := $(NPM_MOD_DIR)/.bin

EXTERNAL_LIB_DIR := $(CURDIR)/extlib
TOOLS_DIR := $(CURDIR)/tools
DIST_DIR := $(CURDIR)/../dist/chrome
ZIP_PATH := $(CURDIR)/../treestyletab-chrome.zip

RUNTIME_DIRS := _locales compat common options background sidebar resources extlib

.PHONY: all chrome zip icons install_dependency lint format knip init_extlib update_extlib install_extlib fix_locale_errors

all: chrome zip

install_dependency:
	[ -e "$(NPM_BIN_DIR)/eslint" -a -e "$(NPM_BIN_DIR)/jsonlint" -a -e "$(NPM_BIN_DIR)/knip" -a -d "$(NPM_MOD_DIR)/@resvg/resvg-js" ] || npm install

lint: install_dependency
	"$(NPM_BIN_DIR)/eslint" . --report-unused-disable-directives
	find . -type d \( -name node_modules -o -name extlib \) -prune -o -type f -name '*.json' -print | xargs "$(NPM_BIN_DIR)/jsonlint" --quiet

format: install_dependency
	"$(NPM_BIN_DIR)/eslint" . --report-unused-disable-directives --fix

# Find unused exports and dependencies across the project (https://knip.dev/)
knip: install_dependency
	"$(NPM_BIN_DIR)/knip"

icons: install_dependency
	node "$(TOOLS_DIR)/generate-icons.mjs"

chrome: init_extlib install_extlib icons
	rm -rf "$(DIST_DIR)"
	mkdir -p "$(DIST_DIR)"
	cp manifest.json "$(DIST_DIR)/"
	cp -R $(RUNTIME_DIRS) "$(DIST_DIR)/"
	rm -f "$(DIST_DIR)/background/background.html"
	node "$(TOOLS_DIR)/patch-svg-icons.mjs" "$(DIST_DIR)"
	find "$(DIST_DIR)" \( -name '.*' -o -name '*.md' -o -name 'CLAUDE*.md' \) -not -name '.gitkeep' -delete
	find "$(DIST_DIR)" -name '.gitkeep' -delete
	@echo "Built unpacked Chrome extension at $(DIST_DIR)"

zip: chrome
	rm -f "$(ZIP_PATH)"
	cd "$(DIST_DIR)" && zip -r -9 "$(ZIP_PATH)" . -x '*/.*' >/dev/null
	@echo "Built Chrome package at $(ZIP_PATH)"

init_extlib:
	[ -e ../submodules/qrcode-generator/js/dist/qrcode.mjs ] || git submodule update --init

update_extlib:
	git submodule foreach 'git checkout trunk || git checkout main || git checkout master && git pull'

install_extlib: install_dependency
	rm -f $(EXTERNAL_LIB_DIR)/*.css
	rm -f $(EXTERNAL_LIB_DIR)/*.html
	rm -f $(EXTERNAL_LIB_DIR)/*.js
	rm -f $(EXTERNAL_LIB_DIR)/*.map
	rm -f $(EXTERNAL_LIB_DIR)/*.mjs
	rm -rf $(EXTERNAL_LIB_DIR)/codemirror-theme
	mkdir -p $(EXTERNAL_LIB_DIR)/codemirror-theme
	cp ../submodules/webextensions-lib-event-listener-manager/EventListenerManager.js $(EXTERNAL_LIB_DIR)/
	cp ../submodules/webextensions-lib-tab-favicon-helper/TabFavIconHelper.js $(EXTERNAL_LIB_DIR)/; echo 'export default TabFavIconHelper;' >> $(EXTERNAL_LIB_DIR)/TabFavIconHelper.js
	cp ../submodules/webextensions-lib-rich-confirm/RichConfirm.js $(EXTERNAL_LIB_DIR)/
	cp ../submodules/webextensions-lib-rich-confirm/RichConfirmDialog.* $(EXTERNAL_LIB_DIR)/
	cp ../submodules/webextensions-lib-menu-ui/MenuUI.js $(EXTERNAL_LIB_DIR)/; echo 'export default MenuUI;' >> $(EXTERNAL_LIB_DIR)/MenuUI.js
	cp ../submodules/webextensions-lib-configs/Configs.js $(EXTERNAL_LIB_DIR)/; echo 'export default Configs;' >> $(EXTERNAL_LIB_DIR)/Configs.js
	cp ../submodules/webextensions-lib-options/Options.js $(EXTERNAL_LIB_DIR)/; echo 'export default Options;' >> $(EXTERNAL_LIB_DIR)/Options.js
	cp ../submodules/webextensions-lib-l10n/l10n.js $(EXTERNAL_LIB_DIR)/; echo 'export default l10n;' >> $(EXTERNAL_LIB_DIR)/l10n.js
	cp ../submodules/webextensions-lib-l10n/l10n.js $(EXTERNAL_LIB_DIR)/l10n-classic.js; echo 'window.l10n = l10n;' >> $(EXTERNAL_LIB_DIR)/l10n-classic.js
	cp ../submodules/webextensions-lib-dom-updater/src/diff.js $(EXTERNAL_LIB_DIR)/
	cp ../submodules/webextensions-lib-dom-updater/src/dom-updater.js $(EXTERNAL_LIB_DIR)/
	cp ../submodules/webextensions-lib-placeholder-parser/src/placeholder-parser.js $(EXTERNAL_LIB_DIR)/
	cp ../submodules/webextensions-lib-cross-context-messaging/cross-context-messaging-*.js $(EXTERNAL_LIB_DIR)/
	cp ../submodules/qrcode-generator/js/dist/qrcode.mjs $(EXTERNAL_LIB_DIR)/
	echo "/* CodeMirror version $$(cat node_modules/codemirror/package.json | jq -r .version) */" > $(EXTERNAL_LIB_DIR)/codemirror.js
	cp $(EXTERNAL_LIB_DIR)/codemirror.js $(EXTERNAL_LIB_DIR)/codemirror.css
	cp $(EXTERNAL_LIB_DIR)/codemirror.js $(EXTERNAL_LIB_DIR)/codemirror-mode-css.js
	cat node_modules/codemirror/lib/codemirror.js >> $(EXTERNAL_LIB_DIR)/codemirror.js; echo 'window.CodeMirror = CodeMirror;' >> $(EXTERNAL_LIB_DIR)/codemirror.js
	cat node_modules/codemirror/lib/codemirror.css >> $(EXTERNAL_LIB_DIR)/codemirror.css
	cat node_modules/codemirror/mode/css/css.js >> $(EXTERNAL_LIB_DIR)/codemirror-mode-css.js
	cp node_modules/codemirror/theme/*.css $(EXTERNAL_LIB_DIR)/codemirror-theme/
	cp node_modules/dompurify/dist/purify.es.mjs $(EXTERNAL_LIB_DIR)/
	cp node_modules/morphdom/dist/morphdom-esm.js $(EXTERNAL_LIB_DIR)/
	node "$(TOOLS_DIR)/patch-extlib.mjs"

fix_locale_errors:
	find ./_locales -name messages.json | xargs "$(TOOLS_DIR)/shell/escape-special-characters.sh"
	find ./_locales -name messages.json | xargs "$(TOOLS_DIR)/shell/remove-blank-entries.sh"
