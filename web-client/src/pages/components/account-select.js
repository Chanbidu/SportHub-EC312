export const normalizeOptionText = text => String(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();

export function nextEnabledOption(options, start, direction = 1) {
  for (let offset = 0; offset < options.length; offset++) {
    const index = ((start + direction * offset) % options.length + options.length) % options.length;
    if (!options[index].disabled) return index;
  }
  return -1;
}

export function matchingOption(options, text) {
  const query = normalizeOptionText(text);
  return options.findIndex(option => !option.disabled && normalizeOptionText(option.label).startsWith(query));
}
