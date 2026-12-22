export async function serializeRadioCommands(commands) {
  const results = [];
  for (const command of commands) {
    if (typeof command !== "function") {
      throw new TypeError("Radio command must be a function");
    }
    results.push(await command());
  }
  return results;
}
