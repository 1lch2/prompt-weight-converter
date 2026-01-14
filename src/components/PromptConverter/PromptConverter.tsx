import { useState } from 'react';
import './PromptConverter.css';
import { webuiToNai, naiToWebui } from '../../utils/converter';

export const PromptConverter = () => {
  const [webuiPrompt, setWebuiPrompt] = useState('');
  const [naiPrompt, setNaiPrompt] = useState('');

  const handleWebuiChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value;
    setWebuiPrompt(value);

    if (value.trim()) {
      try {
        const converted = webuiToNai(value);
        setNaiPrompt(converted);
      } catch (error) {
        console.error('Conversion error:', error);
      }
    } else {
      setNaiPrompt('');
    }
  };

  const handleNaiChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value;
    setNaiPrompt(value);

    if (value.trim()) {
      try {
        const converted = naiToWebui(value);
        setWebuiPrompt(converted);
      } catch (error) {
        console.error('Conversion error:', error);
      }
    } else {
      setWebuiPrompt('');
    }
  };

  const handleClear = () => {
    setWebuiPrompt('');
    setNaiPrompt('');
  };

  return (
    <div className='container'>
      <header className='header'>
        <h1>提示词权重格式转换器</h1>
      </header>
      <div className='prompt-converter'>
        <div className='textareas-container'>
          <div className='textarea-wrapper webui'>
            <label className='prompt-box' htmlFor='webui'>
              Web UI (ComfyUI) 提示词
            </label>
            <textarea
              name='webui'
              id='webui'
              placeholder='输入 WebUI 格式提示词'
              value={webuiPrompt}
              onChange={handleWebuiChange}
            />
          </div>
          <div className='textarea-wrapper nai'>
            <label className='prompt-box' htmlFor='nai'>
              Novel AI 提示词
            </label>
            <textarea
              name='nai'
              id='nai'
              placeholder='输入 NAI 格式提示词'
              value={naiPrompt}
              onChange={handleNaiChange}
            />
          </div>
        </div>
        <div className='clear-buttons'>
          <button className='clear-button' onClick={handleClear}>
            清空文本框
          </button>
        </div>
      </div>
    </div>
  );
};
