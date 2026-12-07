globalThis.SubtitleCodec = {
  decode(buffer) {
    const bytes = new Uint8Array(buffer);
    let encoding;
    if (bytes[0] === 0xff && bytes[1] === 0xfe) encoding = 'utf-16le';
    else if (bytes[0] === 0xfe && bytes[1] === 0xff) encoding = 'utf-16be';
    else {
      let evenZeros = 0;
      let oddZeros = 0;
      const sampleLength = Math.min(bytes.length, 4096);
      for (let i = 0; i < sampleLength; i++) {
        if (bytes[i] === 0) {
          if (i % 2) oddZeros++;
          else evenZeros++;
        }
      }
      if (sampleLength >= 8 && oddZeros > sampleLength * 0.2 && evenZeros < sampleLength * 0.05) encoding = 'utf-16le';
      else if (sampleLength >= 8 && evenZeros > sampleLength * 0.2 && oddZeros < sampleLength * 0.05) encoding = 'utf-16be';
    }

    if (encoding) return new TextDecoder(encoding, { fatal: true }).decode(bytes);
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch (error) {
      if (error.name !== 'TypeError') throw error;
      try {
        return new TextDecoder('windows-1254', { fatal: true }).decode(bytes);
      } catch (winError) {
        if (winError.name !== 'TypeError') throw winError;
        return new TextDecoder('windows-1254').decode(bytes);
      }
    }
  },

  async read(file) {
    return this.decode(await file.arrayBuffer());
  }
};
