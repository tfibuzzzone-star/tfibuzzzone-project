(function (blocks, element, blockEditor) {
    'use strict';

    blocks.registerBlockType('tfbz/cinema-dossier', {
        apiVersion: 3,
        title: 'TFIBuzzZone Movie Dossier',
        category: 'theme',
        supports: { html: false, multiple: false },
        edit: function () {
            return element.createElement('div', blockEditor.useBlockProps(), 'Movie details, trailer, credits and streaming links render on each published film.');
        },
        save: function () {
            return null;
        },
    });
}(window.wp.blocks, window.wp.element, window.wp.blockEditor));
