<?php
// Solo para la base temporal generada en el laboratorio.
if ( !defined('WP_CLI') || !WP_CLI || !defined('WP_HTTP_BLOCK_EXTERNAL') || !WP_HTTP_BLOCK_EXTERNAL || wp_parse_url(home_url(), PHP_URL_HOST) !== '127.0.0.1' || get_bloginfo('name') !== 'QA' ) exit(1);
function mcp_qa($method, $params=[]) {
 $req=new WP_REST_Request('POST','/pautio/v1/mcp');
 $req->set_header('Content-Type','application/json');
 $req->set_body(wp_json_encode(['jsonrpc'=>'2.0','id'=>1,'method'=>$method,'params'=>$params]));
 $response=rest_do_request($req);
 if(!is_user_logged_in())return $response->get_status();
 $data=$response->get_data();
 if($response->get_status()!==200 || !isset($data['result']) || !empty($data['result']['isError']))WP_CLI::error('Fallo en '.$method.' '.($params['name']??''));
 return $data['result'];
}
wp_set_current_user(0);
if(mcp_qa('tools/list')!==401) WP_CLI::error('Sin sesión');
wp_set_current_user(1);
mcp_qa('initialize',['protocolVersion'=>'2025-06-18']);
$tools=mcp_qa('tools/list')['tools'];
if(count($tools)!==8)WP_CLI::error('Nº herramientas');
$round=Pautio_Store::active_round();
$threads=Pautio_Store::list_threads(['round_id'=>$round['id'],'status'=>'all']);
if(empty($threads))WP_CLI::error('Falta el hilo de prueba');
$id=(int)$threads[0]['id'];
foreach(['list_rounds'=>[],'list_threads'=>['status'=>'all'],'get_thread'=>['thread_id'=>$id],'get_page_context'=>['thread_id'=>$id],'get_round_summary'=>[],'update_thread'=>['thread_id'=>$id,'status'=>'open'],'reply_thread'=>['thread_id'=>$id,'body'=>'Respuesta por MCP']] as $name=>$args){
 mcp_qa('tools/call',['name'=>$name,'arguments'=>$args]);
 WP_CLI::log('OK '.$name);
}
mcp_qa('tools/call',['name'=>'update_thread','arguments'=>['thread_id'=>$id,'status'=>'resolved']]);
$comments=Pautio_Store::get_comments($id);
if(end($comments)['body']!=='Respuesta por MCP'||Pautio_Store::get_thread($id)['status']!=='resolved')WP_CLI::error('Persistencia');
WP_CLI::success('MCP por REST local, escritura comprobada');

$dup=Pautio_Store::create_thread(['round_id'=>$round['id'],'url'=>'/?token=privado&ficha=2&utm_source=prueba'],'Duplicado de prueba',Pautio_Auth::current_actor());
if(is_wp_error($dup)||Pautio_Store::get_thread($dup)['url']!=='/?ficha=2')WP_CLI::error('Normalización de URL');
mcp_qa('tools/call',['name'=>'merge_threads','arguments'=>['source_id'=>$dup,'target_id'=>$id]]);
if(Pautio_Store::get_thread($dup)['status']!=='merged')WP_CLI::error('Fusión');
WP_CLI::success('Fusión y URL');
