import React from 'react';

import '@studyroom/design/tokens.css';
import './privacyPolicy.css';

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '../../components/accordion/Accordion';

import { EFFECTIVE_DATE } from './effectiveDate';
import { buildSections, INTRO, PENDING, SUMMARY } from './privacyPolicyContent';

// 문자열, PENDING, 둘을 섞은 배열을 화면 글자로 바꾼다.
const toText = value =>
  [value]
    .flat()
    .map(part => (part === PENDING ? '확인 중' : part))
    .join('');

const formatDate = date => {
  const [year, month, day] = date.split('-').map(Number);
  return `${year}년 ${month}월 ${day}일`;
};

const List = ({ items }) => (
  <ul className="privacy-list">
    {items.map((item, index) => (
      <li key={index}>
        {item.items ? (
          <>
            {toText(item.text)}
            <List items={item.items} />
          </>
        ) : (
          toText(item)
        )}
      </li>
    ))}
  </ul>
);

// 열이 넷 이상인 표는 휴대폰 폭에 들어가지 않아 행마다 항목 이름과 값을 세로로 놓는다.
const Table = ({ head, rows }) => {
  if (head.length > 3) {
    return rows.map((row, rowIndex) => (
      <table key={rowIndex} className="privacy-facts privacy-facts-boxed">
        <tbody>
          {row.map((cell, index) => (
            <tr key={head[index]}>
              <th scope="row">{head[index]}</th>
              <td>{toText(cell)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    ));
  }
  return (
    <table className="privacy-table">
      <thead>
        <tr>
          {head.map(name => (
            <th key={name} scope="col">
              {name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, rowIndex) => (
          <tr key={rowIndex}>
            {row.map((cell, index) => (
              <td key={head[index]}>{toText(cell)}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
};

const Block = ({ block }) => {
  if (block.type === 'heading')
    return <h2 className="privacy-subtitle">{block.text}</h2>;
  if (block.type === 'list') return <List items={block.items} />;
  if (block.type === 'table')
    return <Table head={block.head} rows={block.rows} />;
  return <p>{toText(block.text)}</p>;
};

const PrivacyPolicy = () => (
  <div className="privacy px-8 pb-8 break-keep">
    <h1 className="privacy-title">개인정보 처리방침</h1>
    <p className="privacy-meta">
      {EFFECTIVE_DATE === null
        ? '시행 전 초안입니다.'
        : `시행일 ${formatDate(EFFECTIVE_DATE)}`}
    </p>

    <div className="privacy-summary">
      <table className="privacy-facts">
        <tbody>
          {SUMMARY.map(({ label, lines }) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              <td>
                {lines.map((line, index) => (
                  <div key={index}>{toText(line)}</div>
                ))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>

    <p className="privacy-intro">{INTRO}</p>

    <Accordion type="multiple" className="privacy-sections">
      {buildSections(EFFECTIVE_DATE).map(section => (
        <AccordionItem key={section.title} value={section.title}>
          <AccordionTrigger className="hover:no-underline">
            <span className="text-lg font-semibold">{section.title}</span>
          </AccordionTrigger>
          <AccordionContent>
            <div className="privacy-body">
              {section.blocks.map((block, index) => (
                <Block key={index} block={block} />
              ))}
            </div>
          </AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  </div>
);

export default PrivacyPolicy;
