import {beforeEach,expect,it,vi} from 'vitest';

const rpc=vi.hoisted(()=>vi.fn());

vi.mock('./incidentBackend',()=>({incidentRpc:rpc}));

import {createConversation,sendConversationMessage,readConversation,setConversationMember} from './messagingBackend';

const session={access_token:'jwt',refresh_token:'r',expires_at:Date.now()/1000+3600,user:{id:'sender',email:'sender@example.test'}};

beforeEach(()=>{rpc.mockReset();});

it('rejects empty or excessive bodies without a request',async()=>{await expect(sendConversationMessage(session,'id','c','  ')).rejects.toThrow('1–4,000');await expect(sendConversationMessage(session,'id','c','x'.repeat(4001))).rejects.toThrow();expect(rpc).not.toHaveBeenCalled();});

it('uses stable message IDs and never supplies sender identity',async()=>{await sendConversationMessage(session,'retry-id','c',' hello ');expect(rpc).toHaveBeenCalledWith(session,'send_conversation_message',{p_id:'retry-id',p_conversation:'c',p_body:'hello'});});

it('validates direct member count and group size',async()=>{await expect(createConversation(session,'id','community','direct','Title',['a','b'])).rejects.toThrow();await expect(createConversation(session,'id','community','group','Title',Array.from({length:50},(_,i)=>String(i)))).rejects.toThrow();expect(rpc).not.toHaveBeenCalled();});

it('passes scoped creation and explicit membership/read mutations to authorized RPCs',async()=>{await createConversation(session,'id','community','group',' Group ',['a','b']);await readConversation(session,'id','9007199254740993');await setConversationMember(session,'id','b',false);expect(rpc.mock.calls.map(c=>c[1])).toEqual(['create_conversation','read_conversation','set_conversation_member']);expect(rpc.mock.calls[1][2].p_through).toBe('9007199254740993');});

it('propagates access and persistence errors without success',async()=>{rpc.mockRejectedValue(new Error('Not authorized'));await expect(sendConversationMessage(session,'id','c','Hello')).rejects.toThrow('Not authorized');});

