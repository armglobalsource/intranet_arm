import { Injectable, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, timingSafeEqual } from 'crypto';

export function verifyPaymentSignature(secret:string,id:string,requestId:string,signature:string) {
 const parts=Object.fromEntries(signature.split(',').map(p=>p.trim().split('=')));
 if(!secret||!/^\d+$/.test(id)||!requestId||!/^\d+$/.test(parts.ts??'')||! /^[a-f0-9]{64}$/i.test(parts.v1??''))return false;
 const expected=createHmac('sha256',secret).update(`id:${id};request-id:${requestId};ts:${parts.ts};`).digest();
 return timingSafeEqual(expected,Buffer.from(parts.v1,'hex'));
}
/** Un pago de Mercado Pago con cada condición de aceptación ya evaluada. */
export interface InspectedPayment { payment:any; id:string; status:string; statusDetail:string; amount:number; currency:string; sameReference:boolean; sameMode:boolean; sameSeller:boolean }
@Injectable()
export class EventPaymentService {
 constructor(private readonly config:ConfigService){}
 mode(): 'test'|'production'|'disabled' {
  const mode=this.config.get<string>('EVENT_PAYMENTS_MODE');
  return mode==='test'||mode==='production'?mode:'disabled';
 }
 assertConfigured(){
  this.token();
  if(!this.config.get('MERCADOPAGO_WEBHOOK_SECRET'))throw new ServiceUnavailableException('Falta configurar la firma de notificaciones de Mercado Pago.');
 }
 private token(){
  const mode=this.mode();
  const token=this.config.get<string>(mode==='production'?'MERCADOPAGO_ACCESS_TOKEN':'MERCADOPAGO_TEST_ACCESS_TOKEN');
  if(mode==='disabled'||!token)throw new ServiceUnavailableException('Los pagos todavía no están configurados.');
  if(mode==='production'&&(!/^\d+$/.test(this.config.get<string>('MERCADOPAGO_COLLECTOR_ID')??'')||this.config.get('VERCEL_ENV')!=='production'))throw new ServiceUnavailableException('Los pagos reales requieren Production y la cuenta receptora configurada.');
  return token;
 }
 async request(path:string,body?:unknown){
  const response=await fetch(`https://api.mercadopago.com${path}`,{method:body?'POST':'GET',headers:{Authorization:`Bearer ${this.token()}`,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw new ServiceUnavailableException('Mercado Pago no respondió. Puedes volver a intentarlo sin repetir tu inscripción.');
  return response.json();
 }
 async assertSeller(){
  const seller=await this.request('/users/me');
  const test=Array.isArray(seller.tags)&&seller.tags.includes('test_user');
  if(seller.site_id!=='MLC'||!Array.isArray(seller.tags))throw new ServiceUnavailableException('Configura un vendedor de Mercado Pago Chile.');
  if(this.mode()==='test'&&!test)throw new ServiceUnavailableException('Configura un vendedor de prueba de Mercado Pago Chile.');
  // Mensajes distintos para cada causa: quien configura sabe qué variable corregir (sin exponer IDs ni tokens).
  if(this.mode()==='production'&&test)throw new ServiceUnavailableException('La credencial de producción pertenece a un usuario de prueba de Mercado Pago. Usa el Access Token productivo de la cuenta real que recibe los pagos.');
  if(this.mode()==='production'&&String(seller.id)!==this.config.get<string>('MERCADOPAGO_COLLECTOR_ID'))throw new ServiceUnavailableException('El ID receptor configurado no coincide con la cuenta del Access Token. Usa el User ID de esa cuenta (el número al final del token), no el número de la aplicación.');
  return String(seller.id);
 }
 /** Todo lo que Mercado Pago informa para una referencia, con cada condición evaluada (sin datos personales). */
 async inspectPayments(externalReference:string):Promise<InspectedPayment[]>{
  const seller=await this.assertSeller();
  const data=await this.request(`/v1/payments/search?external_reference=${encodeURIComponent(externalReference)}&sort=date_created&criteria=desc&limit=10`);
  const live=this.mode()==='production';
  return (Array.isArray(data?.results)?data.results:[]).map((p:any)=>{
   // La búsqueda se hace con la credencial del vendedor; si el resultado no trae el receptor, se asume el propio.
   const collector=p.collector_id??p.collector?.id;
   return {payment:p,id:String(p.id),status:String(p.status??''),statusDetail:String(p.status_detail??''),amount:Number(p.transaction_amount),currency:String(p.currency_id??''),
    sameReference:p.external_reference===externalReference,sameMode:p.live_mode===live,sameSeller:collector==null||String(collector)===seller};
  });
 }
 /** Pagos de una inscripción según Mercado Pago, solo del vendedor y entorno configurados. */
 async findPayments(externalReference:string){
  return (await this.inspectPayments(externalReference)).filter((p:InspectedPayment)=>p.sameReference&&p.sameMode&&p.sameSeller).map((p:InspectedPayment)=>p.payment);
 }
 /** IDs a comparar cuando el receptor no coincide; solo se usan recortados en la comprobación del editor. */
 async sellerIds(){
  const seller=await this.request('/users/me');
  return {seller:String(seller.id??''),configured:String(this.config.get<string>('MERCADOPAGO_COLLECTOR_ID')??'')};
 }
 assertRegistrationMode(row:any){
  if((row.snapshot?.paymentMode??'test')!==this.mode())throw new ServiceUnavailableException('Esta inscripción pertenece a otro entorno de pagos. Contacta al organizador.');
  if(this.mode()==='production'&&row.snapshot?.collectorId!==this.config.get('MERCADOPAGO_COLLECTOR_ID'))throw new ServiceUnavailableException('La cuenta receptora cambió. Contacta al organizador.');
 }
 async checkout(row:any,origin:string){
  this.assertConfigured();
  this.assertRegistrationMode(row);
  await this.assertSeller();
  const back=`${origin}/eventos/${encodeURIComponent(row.snapshot.slug)}/inscripcion`;
  const preference=await this.request('/checkout/preferences',{
   external_reference:row.id,
   items:[{id:row.id,title:row.snapshot.title,quantity:1,currency_id:'CLP',unit_price:Number(row.amount)}],
   back_urls:{success:back,pending:back,failure:back},
   notification_url:`${origin}/api/v1/event-payments/webhook`,
   expires:true,expiration_date_to:new Date(row.expires_at).toISOString(),
   // Solo medios que se aprueban al instante (tarjetas y dinero en cuenta): la reserva dura minutos
   // y la entrada existe solo con el pago aprobado. Efectivo y transferencias pueden tardar días.
   payment_methods:{excluded_payment_types:[{id:'ticket'},{id:'atm'},{id:'bank_transfer'}]},
  });
  const url=new URL(preference.init_point);
  if(url.protocol!=='https:'||!['www.mercadopago.cl','mercadopago.cl'].includes(url.hostname)||url.username||url.password||!preference.id)throw new ServiceUnavailableException('No se pudo preparar el enlace de pago.');
  return {id:String(preference.id),url:url.href};
 }
 /**
  * Devuelve un pago (total o parcial) con Mercado Pago. La clave de idempotencia evita devolver dos veces
  * si se reintenta. Solo acepta devoluciones aprobadas o en proceso.
  */
 async refund(paymentId:string,amount:number,idempotencyKey:string){
  if(!/^\d+$/.test(paymentId)||!(amount>0)||!Number.isInteger(amount))throw new ServiceUnavailableException('Datos de devolución inválidos.');
  await this.assertSeller();
  const response=await fetch(`https://api.mercadopago.com/v1/payments/${paymentId}/refunds`,{method:'POST',headers:{Authorization:`Bearer ${this.token()}`,'Content-Type':'application/json','X-Idempotency-Key':idempotencyKey},body:JSON.stringify({amount}),signal:AbortSignal.timeout(20000)});
  const data:any=await response.json().catch(()=>({}));
  if(!response.ok){
   const known:Record<string,string>={'4296':'Mercado Pago indica que este pago ya fue devuelto.','4295':'Mercado Pago no permite devoluciones parciales para este pago.','15016':'El pago es demasiado antiguo para devolverlo desde aquí.'};
   const code=String(data?.cause?.[0]?.code??data?.code??'');
   throw new ServiceUnavailableException(known[code]??`Mercado Pago no aceptó la devolución (código ${response.status}). No se hizo ningún cambio.`);
  }
  if(!['approved','in_process','authorized'].includes(String(data.status)))throw new ServiceUnavailableException(`Mercado Pago dejó la devolución como «${data.status}». Revisa la cuenta antes de reintentar.`);
  return {id:String(data.id),amount:Number(data.amount),status:String(data.status)};
 }
 async payment(id:string,requestId:string,signature:string){
  if(!verifyPaymentSignature(this.config.get('MERCADOPAGO_WEBHOOK_SECRET')??'',id,requestId,signature))throw new UnauthorizedException('Firma de notificación inválida');
  const seller=await this.assertSeller();
  const payment=await this.request(`/v1/payments/${id}`);
  if(payment.live_mode!==(this.mode()==='production')||String(payment.collector_id)!==seller||String(payment.id)!==id)throw new UnauthorizedException('El pago no pertenece al vendedor o entorno configurado');
  return payment;
 }
}
